import { expectDraft } from "./composer-draft";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";

import { expect, test } from "./fixtures";
import {
  CREATED_CHANNEL_ID, fixtureChannelCreate, fixtureCreatedChannelId, fixtureFaces, fixtureJson, fixtureRequestBodies,
  fixtureRequestRecords, fixtureRule, releaseFixture,
} from "./in-page-api-fixtures";
import { editPageMarkdown, pageDocument, pageMarkdown, startedMarkdown } from "./page-document-fixture";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_SPACE, E2E_USER_SENDER, harnessRegistrations, installWorkspaceStubs, routeHumanSocket,
} from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const NOW = "2026-09-26T12:00:00.000Z";
const page = (pageId: string, parentPageId: string | null, title: string, position: string) => ({
  pageId, parentPageId, title, position, accessMode: "open", headRevision: 3, agentSuggestOnly: false,
  canEdit: true, updatedAt: NOW,
});
const BODY = "# Relay\n\n## Status\n\nIn progress\n\n## Notes\n\nnone\n";

type Page = Parameters<Parameters<typeof test>[2]>[0]["page"];

/** The page tree and live-session ticket for one Space's pages. */
async function stubPages(browser: Page, pages: ReturnType<typeof page>[], channels: unknown[] = [E2E_CHANNEL]) {
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels });
  await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages });
  await fixtureJson(browser, "page-live", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/live$/u, {
    protocol: "xmatrix-page-v2.ticket", socketPath: "/ws/pages/space-personal/p-relay", canEdit: true, headRevision: 3,
  });
  await fixtureJson(browser, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
    pageId: "p-relay", headRevision: 3, blocks: [],
  });
  // This reader has read every page to its head, so nothing shows as changed unless a test says so.
  await fixtureJson(browser, "page-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/read$/u, { revision: 3 });
  // Each page's document as read over HTTP, before its live session syncs.
  for (const item of pages) {
    await fixtureJson(browser, `page-document-${item.pageId}`,
      new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${item.pageId}$`, "u"), { page: { ...item, body: BODY,
        revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: NOW } } });
  }
}

/**
 * A stand-in for the page's session object: the same Yjs sync protocol over
 * the page socket, relaying edits and awareness between everyone connected,
 * as the session does. Its `connect` hands a test the socket's send, to push more.
 */
const sessionSockets = new WeakMap<Y.Doc, Set<(data: Uint8Array, from: object) => void>>();
async function servePageSession(browser: Page, server: Y.Doc,
  on: { connect?: (send: (data: Uint8Array) => void) => void; clientUpdate?: () => void; syncAfterMs?: number;
    headReady?: Promise<void> } = {}) {
  const peers = sessionSockets.get(server) ?? new Set();
  sessionSockets.set(server, peers);
  await browser.routeWebSocket(/\/ws\/pages\//u, async (socket) => {
    const self = {};
    const send = (data: Uint8Array) => socket.send(Buffer.from(data));
    const relay = (data: Uint8Array, from: object) => { if (from !== self) send(data); };
    if (on.syncAfterMs) await new Promise((resolve) => setTimeout(resolve, on.syncAfterMs));
    send(encodePageSync(encoder => syncProtocol.writeSyncStep1(encoder, server)));
    const notice = encoding.createEncoder();
    encoding.writeVarUint(notice, 2);
    encoding.writeVarString(notice, JSON.stringify({ type: "session", headRevision: 3, canEdit: true }));
    const tellHead = () => send(encoding.toUint8Array(notice));
    if (on.headReady) void on.headReady.then(tellHead);
    else tellHead();
    peers.add(relay);
    socket.onMessage((message) => {
      if (typeof message === "string") return;
      const data = new Uint8Array(message);
      const decoder = decoding.createDecoder(data);
      const type = decoding.readVarUint(decoder);
      // Awareness (cursors, who is where) goes to everyone else as it came.
      if (type === 1) for (const peer of peers) peer(data, self);
      if (type !== 0) return;
      const reply = encoding.createEncoder();
      encoding.writeVarUint(reply, 0);
      if (syncProtocol.readSyncMessage(decoder, reply, server, self) === syncProtocol.messageYjsUpdate) {
        on.clientUpdate?.();
      }
      if (encoding.length(reply) > 1) send(encoding.toUint8Array(reply));
    });
    server.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === self) return;
      send(encodePageSync(encoder => syncProtocol.writeUpdate(encoder, update)));
    });
    on.connect?.(send);
  });
}

/** Starting a conversation from a page: the conversation it creates and the link tying it to a section. */
async function stubPageConversation(browser: Page, channel: Record<string, unknown>, link: { linkId: string; blockId: string }) {
  await fixtureChannelCreate(browser, "channel-create", channel);
  await fixtureJson(browser, "link-create", /\/api\/xmatrix\/spaces\/[^/]+\/page-links$/u, { link: {
    ...link, conversationId: channel.id, pageId: "p-relay", source: "manual", createdAt: NOW, lastSeenAt: NOW,
    anchor: null, resolvedAt: null } }, { method: "POST" });
}

/** The runtimes the Space can start, which a page's reader may call to write with them. */
async function stubWriters(browser: Page, harnesses: string[]) {
  const registrations = harnessRegistrations(harnesses);
  await fixtureJson(browser, "registration-catalog", "**/agent-registrations", { registrations,
    capabilities: registrations.map((registration) => ({ harness: registration.key.harness, models: [], locations: [registration] })) });
}

/** A page as it is, and the suggestion an Agent co-writing it made against it. */
const SUGGEST_LIVE = "# Relay\n\n## Status\n\nPlanned for next week.\n\n## Plan\n\nMove the relay.\n\n## Notes\n\nnone\n";
const SUGGEST_BODY = "# Relay\n\n## Status\n\nShipped this week.\n\n## Plan\n\nMove the relay, then drain the queue.\n\n" +
  "## Risks\n\nLate reviews\n\n## Notes\n\nDNS is ready.\n";

/** One suggestion waiting on the page, revision 5 against revision 3, and the review that ends its wait. */
async function stubSuggestion(browser: Page) {
  // The suggesting Agent's face is read by its Instance.
  await fixtureFaces(browser, { "agent:a-claude": "/agent-vendors/claude.svg" });
  await fixtureJson(browser, "page-suggestions", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/suggestions$/u, { suggestions: [
    { revision: 5, kind: "suggestion", basedOnRevision: 3, authors: [{ kind: "agent", id: "a-claude", label: "claude:2" }],
      conversationIds: [E2E_CHANNEL.id], createdAt: NOW }] }, { method: "GET" });
  for (const [revision, body] of [[3, SUGGEST_LIVE], [5, SUGGEST_BODY]] as const) {
    await fixtureJson(browser, `revision-${revision}`, new RegExp(`/api/xmatrix/spaces/[^/]+/pages/p-relay\\?revision=${revision}$`, "u"),
      { page: { ...page("p-relay", null, "Relay", "V"), body,
        revisionInfo: { revision, kind: revision === 5 ? "suggestion" : "edit", authors: [], conversationIds: [], createdAt: NOW } } });
  }
  await fixtureJson(browser, "suggestion-review", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/suggestions\/review$/u,
    { reviewedThrough: 5 }, { method: "POST" });
}

/** claude:2 on Relay from a live Run of the general conversation, writing in Notes. */
async function stubClaudeWritingNotes(browser: Page) {
  await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
    pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-claude", name: "claude:2", status: "busy",
      conversationId: E2E_CHANNEL.id, activity: "editing", blockId: "notes", harness: "claude" }] }],
  });
}

/** On a phone Pages opens on its list: this opens Relay from it, its live session holding `session`. */
/**
 * Opens the Pages area on the Space's first page. A desktop lands on the Overview (pages-overview.spec.ts);
 * these tests are about a page, so they open one.
 */
async function openFirstPage(browser: Page) {
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  // A phone lands on the list, and its tests open their page from there.
  if ((browser.viewportSize()?.width ?? 1280) < 768) return;
  await browser.getByTestId("page-tree").locator(".app-page-row-title").first().click();
}

async function openRelayOnPhone(browser: Page, session: Y.Doc, on: Parameters<typeof servePageSession>[2] = {}) {
  await servePageSession(browser, session, on);
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  await browser.getByRole("button", { name: /^Relay/u }).click();
  return browser.getByTestId("page-editor");
}

/** Relay, ready to co-write: the conversation calling the Agent, its link, the co-writing and its first message. */
async function stubCoWriting(browser: Page, blockId: string) {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await stubPageConversation(browser, { ...E2E_CHANNEL, name: "Co-writing Relay" }, { linkId: "l-write", blockId });
  await fixtureJson(browser, "co-writing", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/co-writing$/u,
    { startedAt: NOW }, { method: "POST" });
  await fixtureJson(browser, "write-message", new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"), { message: {} },
    { method: "POST" });
}

/** Opens Pages on a page whose live session holds `body`, and returns its editor. */
async function openLivePage(browser: Page, session: Y.Doc | string = BODY,
  on: Parameters<typeof servePageSession>[2] = {}) {
  await servePageSession(browser, typeof session === "string" ? pageDocument(session) : session, on);
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  return browser.getByTestId("page-editor");
}

/** Selects the line of the page that holds `text`. */
async function selectLine(browser: Page, text: string) {
  // A triple click selects that paragraph. Home would follow whatever block the caret was already in.
  await browser.getByTestId("page-editor").getByText(text, { exact: true }).click({ clickCount: 3 });
}

/** Selects the paragraph and asks to comment on it: the box opens only from the selection menu's *Comment*. */
async function commentOn(browser: Page, text: string) {
  await selectLine(browser, text);
  await browser.getByTestId("page-selection-menu").getByRole("button", { name: "Comment" }).click();
}

for (const width of [1280, 393]) {
  test(`page rows show only summaries of their current revision at ${width}px`, async ({ page: browser }) => {
    await browser.setViewportSize({ width, height: 852 });
    const rows = [
      { ...page("p-current", null, "Current", "A"), summary: { text: "**Ready** to ship", revision: 3, at: NOW } },
      { ...page("p-stale", null, "Outdated", "B"), summary: { text: "Obsolete conclusion", revision: 2, at: NOW } },
      { ...page("p-missing", null, "Missing", "C"), summary: null },
      { ...page("p-reading", null, "Reading", "D"), summary: { text: "Obsolete reading", revision: 2, at: NOW } },
      { ...page("p-editing", null, "Editing", "E"), summary: { text: "Hidden by editor", revision: 3, at: NOW } },
      { ...page("p-discussion", null, "Discussion", "F"), summary: { text: "Hidden by reply", revision: 3, at: NOW } },
    ];
    await stubPages(browser, rows);
    const agent = { instanceId: "i-audit", name: "codex:1", status: "busy", conversationId: E2E_CHANNEL.id,
      activity: "viewing", blockId: "status", section: "Status" };
    const reply = { from: { kind: "user", label: "Ada" }, bodyPreview: "Check the release", sentAt: NOW };
    await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, { pages: [
      { pageId: "p-current", agents: [agent], discussions: { open: 0, unread: 0, latest: null } },
      { pageId: "p-reading", agents: [agent], discussions: { open: 0, unread: 0, latest: null } },
      { pageId: "p-editing", agents: [{ ...agent, activity: "editing" }],
        discussions: { open: 1, unread: 0, latest: reply } },
      { pageId: "p-discussion", agents: [], discussions: { open: 1, unread: 0, latest: reply } },
    ] });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
    const tree = browser.getByTestId(width < 768 ? "page-list" : "page-tree");
    const row = (title: string) => tree.getByRole("button", { name: new RegExp(`^${title} `, "u") });
    await expect(row("Current")).toContainText("Ready to ship");
    await expect(row("Current").locator("strong")).toHaveText("Ready");
    await expect(row("Outdated")).toContainText("Edited");
    await expect(row("Missing")).toContainText("Edited");
    await expect(row("Reading")).toContainText("codex:1 reading");
    await expect(row("Editing")).toContainText("codex:1 editing · Status");
    await expect(row("Discussion")).toContainText("Ada: Check the release");
    await expect(tree).not.toContainText("Obsolete");
    await expect(tree).not.toContainText("Hidden by");
  });
}

test("a page is co-edited live and shows an Agent working on a section", async ({ page: browser }) => {
  await stubPages(browser, [page("p-company", null, "Company", "V"), page("p-relay", "p-company", "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [{ linkId: "l1", conversationId: E2E_CHANNEL.id, pageId: "p-relay", blockId: "status", source: "edit",
      createdAt: NOW, lastSeenAt: NOW }],
  });
  await fixtureJson(browser, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
    pageId: "p-relay", headRevision: 3, blocks: [{ blockId: "notes", present: [], updated: {
      revision: 2, authors: [{ kind: "agent", id: "a1", label: "claude:1" }], conversationIds: [E2E_CHANNEL.id],
      createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString() } }],
  });
  // An Agent whose live Run read the Notes a while ago is still on the page, though its cursor has lapsed;
  // another works on the Status from a live Run.
  await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
    pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-codex", name: "codex:1", status: "idle",
      conversationId: E2E_CHANNEL.id, activity: "viewing", blockId: "notes" }, { instanceId: "i-claude", name: "claude:2",
      status: "busy", conversationId: E2E_CHANNEL.id, activity: "editing", blockId: "status", section: "Status" }],
    discussions: { open: 2, unread: 1, latest: null } }, { pageId: "p-company", agents: [], discussions: { open: 1, unread: 0,
      latest: { from: { kind: "user", label: "Ada" }, bodyPreview: "Ship it Friday?", sentAt: NOW } } }],
  });

  const server = pageDocument(BODY);
  new awarenessProtocol.Awareness(server).setLocalState(null);
  const clientUpdates: number[] = [];
  let connections = 0;
  await servePageSession(browser, server, {
    clientUpdate: () => clientUpdates.push(1),
    connect: (send) => {
      connections++;
      // An Agent starts editing the Status section a moment later.
      setTimeout(() => {
        const agent = encoding.createEncoder();
        encoding.writeVarUint(agent, 1);
        encoding.writeVarUint(agent, 1_234_567);
        encoding.writeVarUint(agent, 1);
        encoding.writeVarString(agent, JSON.stringify({ user: { name: "claude:2", color: "#7a5389", kind: "agent",
          conversationId: E2E_CHANNEL.id }, activity: "editing", block: "status" }));
        const aware = encoding.createEncoder();
        encoding.writeVarUint(aware, 1);
        encoding.writeVarUint8Array(aware, encoding.toUint8Array(agent));
        send(encoding.toUint8Array(aware));
        editPageMarkdown(server, (markdown) => markdown.replace("In progress", "Shipped"), "agent");
      }, 500);
    },
  });

  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  const tree = browser.getByTestId("page-tree");
  await expect(tree).toContainText("Company");
  await expect(tree).toContainText("Relay");
  // A page's row counts its open discussions, in the count chip while one has replies not yet read;
  // its second line says what is happening there, and ends with the faces of the Agents on the page.
  const counts = tree.getByTestId("page-tree-discussions");
  await expect(counts.filter({ has: browser.locator(".app-count-pill") }))
    .toHaveAccessibleName("2 open discussions, 1 with unread replies");
  await expect(counts.filter({ hasNot: browser.locator(".app-count-pill") })).toHaveAccessibleName("1 open discussion");
  await expect(tree.getByTestId("page-tree-agents").locator(".identity-avatar-face")).not.toHaveCount(0);
  await expect(tree.getByRole("button", { name: /^Relay .*claude:2 editing · Status/u })).toBeVisible();
  await expect(tree.getByRole("button", { name: /^Company .*Ada: Ship it Friday\?/u })).toBeVisible();
  // The first page is open; count the sessions of the page we switch to.
  await expect.poll(() => connections).toBeGreaterThan(0);
  connections = 0;
  await tree.getByRole("button", { name: "Relay" }).click();

  const editor = browser.getByTestId("page-editor");
  await expect(editor).toContainText("Shipped");
  // What is said about a section is on its heading, not in a list beside it.
  const status = editor.locator("h2", { hasText: "Status" });
  await expect(status.getByRole("button", { name: "1 conversation about this section" })).toBeVisible();
  await expect(browser.getByTestId("page-outline"), "there is no side panel").toHaveCount(0);

  // The header names no one: who is where shows in the text, and the headings do not draw them again.
  await expect(browser.getByTestId("page-now")).toHaveCount(0);
  await expect(editor.locator(".page-section-present [title*='viewing'], .page-section-present [title*='editing']"))
    .toHaveCount(0);
  // As in Google Docs the text carries no change log: who changed the page last is on History's button.
  await expect(editor).not.toContainText("Updated by");
  await expect(browser.getByTestId("pages-view").getByRole("button", { name: /^Version history/u }))
    .toHaveAttribute("title", "Last edit by claude:1 · 2h ago");

  // The person's own typing reaches the session.
  await editor.getByText("Shipped").click();
  await browser.keyboard.press("End");
  await browser.keyboard.type(" and verified");
  await expect.poll(() => pageMarkdown(server)).toContain("Shipped and verified");
  // Selecting text offers formatting and a comment on the passage. The menu offers a comment rather than opening
  // the box, which would take the caret from the passage; what acts on the whole section is the heading's.
  await browser.keyboard.press("Shift+Home");
  const selection = browser.getByTestId("page-selection-menu");
  await expect(selection.getByRole("button", { name: "Comment" })).toBeVisible();
  expect(await selection.getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim())))
    .toEqual(["Bold", "Italic", "Code", "Link", "Strikethrough", "Comment"]);
  await expect(browser.getByTestId("page-comment-box")).toHaveCount(0);
  await expect(browser.getByTestId("page-toolbar")).toHaveCount(0);
  await browser.screenshot({ path: test.info().outputPath("pages-selection-menu.png") });
  // Each mark's button sets it on the selection and shows it is on; pressed again, it comes off. Shortcuts still work.
  const bold = selection.getByRole("button", { name: "Bold" });
  await bold.click();
  await expect.poll(() => pageMarkdown(server)).toContain("**Shipped and verified**");
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await selection.getByRole("button", { name: "Strikethrough" }).click();
  await expect.poll(() => pageMarkdown(server)).toContain("~~");
  await browser.keyboard.press("ControlOrMeta+Shift+x");
  await expect.poll(() => pageMarkdown(server)).not.toContain("~~");
  await expect(editor.locator(".page-document")).toBeFocused();
  // Link asks for the address and sets it on the selection.
  await selection.getByRole("button", { name: "Link" }).click();
  await browser.getByRole("textbox", { name: "Link address" }).fill("https://example.com/verified");
  await browser.keyboard.press("Enter");
  await expect.poll(() => pageMarkdown(server)).toContain("](https://example.com/verified)");
  expect(clientUpdates.length).toBeGreaterThan(0);
  expect(connections, "the page keeps one live session while it is open").toBe(1);
  await browser.screenshot({ path: test.info().outputPath("pages-live.png") });
});

/** `item`'s document as read over HTTP: BODY at `revision`, one edit after the last. */
function editedPageDocument(item: ReturnType<typeof page>, revision: number) {
  return { page: { ...item, body: BODY, revisionInfo: { revision, kind: "edit", authors: [],
    conversationIds: [], basedOnRevision: revision - 1, createdAt: NOW } } };
}

async function openChannelTouchingRelay(browser: import("@playwright/test").Page, summary?: string,
  stubs?: () => Promise<void>) {
  const relay = page("p-relay", null, "Relay", "V");
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, summary }] });
  await fixtureJson(browser, "general-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages: [], hasMore: false });
  await fixtureJson(browser, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [{ linkId: "l1", conversationId: E2E_CHANNEL.id, pageId: "p-relay", blockId: "status", source: "edit",
      createdAt: NOW, lastSeenAt: NOW }],
  });
  await fixtureJson(browser, "page-relay", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay$/u, editedPageDocument(relay, 3));
  await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [relay] });
  await fixtureJson(browser, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
    pageId: "p-relay", headRevision: 3, blocks: [],
  });
  await stubs?.();
  await browser.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
}

test("a conversation bookmarks the pages it touches, previewing them on hover", async ({ page: browser }) => {
  await openChannelTouchingRelay(browser);
  const cards = browser.getByTestId("conversation-page-cards");
  await expect(cards).toContainText("Relay › Status");
  // Nothing says the section changed, so its small type is what it says now.
  await expect(cards).toContainText("In progress");
  const card = cards.getByRole("button", { name: /Relay › Status/u });
  await card.hover();
  await expect(browser.getByTestId("conversation-page-preview")).toContainText("In progress");
  await card.click();
  await expect(browser.getByTestId("pages-view")).toBeVisible();
  await expect(browser).toHaveURL(/\/pages\?page=p-relay/u);
});

test("a page bookmark preserves and renders leading bold in its status and hover preview", async ({ page: browser }) => {
  await openChannelTouchingRelay(browser, undefined, async () => {
    const doc = editedPageDocument(page("p-relay", null, "Relay", "V"), 3);
    doc.page.body = BODY.replace("In progress", "**状态**：已上线。 *shared* `syntax` ~~old~~ [notes](https://example.test)");
    await fixtureJson(browser, "page-relay", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay$/u, doc);
  });
  const detail = browser.getByTestId("conversation-page-cards").locator(".conversation-page-bookmark-detail");
  await expect(detail.locator("strong")).toHaveText("状态");
  await expect(detail.locator("em")).toHaveText("shared");
  await expect(detail.locator("code")).toHaveText("syntax");
  await expect(detail.locator("s")).toHaveText("old");
  await expect(detail).toHaveText("状态：已上线。 shared syntax old notes");
  await expect(detail.locator("a")).toHaveCount(0);
  await browser.getByTestId("conversation-page-chip").hover();
  const preview = browser.getByTestId("conversation-page-preview");
  await expect(preview.locator("strong")).toHaveText("状态");
});

test("a bookmark says in small type what the last change to its section did", async ({ page: browser }) => {
  await openChannelTouchingRelay(browser, undefined, async () => {
    // claude's revision 3 turned the section's "Planned" into "In progress".
    await fixtureJson(browser, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/awareness(?:\?.*)?$/u, {
      pageId: "p-relay", headRevision: 3, blocks: [{ blockId: "status", present: [], discussions: [],
        updated: { revision: 3, authors: [{ kind: "agent", id: "a1", label: "claude" }],
          conversationIds: [E2E_CHANNEL.id], createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString() } }],
    });
    await fixtureJson(browser, "page-relay-revision-2", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\?revision=2$/u,
      { page: { ...page("p-relay", null, "Relay", "V"), body: BODY.replace("In progress", "Planned"),
        revisionInfo: { revision: 2, kind: "edit", authors: [], conversationIds: [], basedOnRevision: 1, createdAt: NOW } } });
    const doc = editedPageDocument(page("p-relay", null, "Relay", "V"), 3);
    doc.page.body = BODY.replace("In progress", "**In progress**");
    await fixtureJson(browser, "page-relay", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay$/u, doc);
  });
  const card = browser.getByTestId("conversation-page-cards").getByRole("button", { name: /Relay › Status/u });
  await expect(card).toContainText("claude 2h ago");
  await expect(card).toContainText("In progress");
  await expect(card.locator(".conversation-page-bookmark-detail strong")).toHaveText("In progress");
  await expect(card).not.toContainText("Planned");
});

for (const width of [1000, 1440, 1600]) for (const refused of [false, true]) {
  test(`desktop co-writing keeps startup feedback out of the document at ${width}px (${refused ? "refused" : "accepted"})`, async ({ page: browser }) => {
    await browser.setViewportSize({ width, height: 900 });
    await stubCoWriting(browser, "");
    await stubWriters(browser, ["claude", "codex"]);
    if (refused) {
      await fixtureRule(browser, { id: "writer-create", pattern: /\/api\/xmatrix\/channels$/u, method: "POST",
        responder: { kind: "deferred", status: 403, json: { error: "forbidden" } } });
    } else {
      await fixtureChannelCreate(browser, "writer-create", { ...E2E_CHANNEL, name: "Co-writing Relay" });
      await fixtureRule(browser, { id: "writer-co-writing", pattern: /\/pages\/p-relay\/co-writing$/u, method: "POST",
        responder: { kind: "deferred", json: { startedAt: NOW } } });
    }
    const editor = await openLivePage(browser);
    await expect(editor).toContainText("In progress");
    const titleTop = (await editor.locator("h1").first().boundingBox())!.y;
    const controls = browser.getByTestId("page-controls");
    // On a desktop an Agent is called from the text: `@` and its name.
    await expect(controls.getByRole("button", { name: /Co-write/u })).toHaveCount(0);
    await editor.getByText("In progress").click();
    await browser.keyboard.press("End");
    await browser.keyboard.type(" @cod");
    await browser.getByTestId("page-agent-menu").getByRole("option", { name: /codex/u }).click();
    const article = browser.getByTestId("pages-view").locator("article");
    await expect(article.getByRole("status")).toHaveCount(0);
    expect((await editor.locator("h1").first().boundingBox())!.y).toBe(titleTop);
    if (!refused) {
      const writing = await fixtureCreatedChannelId(browser, "writer-create");
      const now = new Date().toISOString();
      await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [{
        linkId: "l-write", conversationId: writing, pageId: "p-relay", blockId: "", source: "manual",
        createdAt: now, lastSeenAt: now, anchor: null, resolvedAt: null,
      }] });
    }
    await releaseFixture(browser, refused ? "writer-create" : "writer-co-writing");
    await expect(controls.getByRole("status")).toHaveCount(0);
    if (refused) {
      const failed = editor.getByRole("button", { name: "@codex: Failed. Show invocation details" });
      await expect(failed).toBeVisible();
      await failed.click();
      await expect(browser.getByRole("dialog", { name: "@codex", exact: true })).toContainText("Couldn't start the Agent");
      expect(await fixtureRequestBodies(browser, "write-message")).toEqual([]);
      return;
    }
    await expect.poll(async () => (await fixtureRequestBodies(browser, "write-message"))[0]?.body)
      .toMatch(/^@codex page:p-relay/u);
    await expect(browser.getByText("Write in the page; your Agent responds here.", { exact: false })).toHaveCount(0);
    await expect(browser).not.toHaveURL(/conversation=/u);
    expect((await editor.locator("h1").first().boundingBox())!.y).toBe(titleTop);
    await browser.screenshot({ path: test.info().outputPath(`co-writing-${width}.png`) });
    if (width === 1600) {
      const card = browser.getByTestId("page-margin").getByTestId("page-margin-card");
      await expect(card).toHaveCount(1);
      await expect(card).toBeVisible();
      await card.click();
      await expect(browser).toHaveURL(new RegExp(`conversation=${await fixtureCreatedChannelId(browser, "writer-create")}`, "u"));
    }
  });
}

test("an `@` calling a live Instance names its conversation, since Instance names repeat across conversations", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1440, height: 900 });
  // grok:1 works on this page from two conversations; each is a different Instance under the same name. The one in
  // "Daily costs" is busy finishing something else.
  const plans = { ...E2E_CHANNEL, id: "11111111-1111-4111-8111-111111111111", name: "Surf lessons" };
  const costs = { ...E2E_CHANNEL, id: "22222222-2222-4222-8222-222222222222", name: "Daily costs" };
  await stubPages(browser, [page("p-relay", null, "Relay", "V")], [E2E_CHANNEL, plans, costs]);
  await stubWriters(browser, ["grok"]);
  const recent = new Date(Date.now() - 60_000).toISOString();
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [plans, costs].map((channel) => ({ linkId: `l-${channel.id}`, conversationId: channel.id, pageId: "p-relay",
      blockId: "status", source: "edit", createdAt: NOW, lastSeenAt: recent, anchor: null, resolvedAt: null })),
    conversations: [plans, costs].map((channel) => ({ conversationId: channel.id, name: channel.name, activityAt: recent,
      headSequence: 0, readSequence: 0, lastMessage: null,
      agents: [{ instanceId: `i-grok-${channel.name}`, name: "grok:1", harness: "grok",
        status: channel === costs ? "busy" : "idle" }] })),
  });
  await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
    pages: [{ pageId: "p-relay", agents: [plans, costs].map((channel) => ({ instanceId: `i-grok-${channel.name}`,
      name: "grok:1", harness: "grok", status: channel === costs ? "busy" : "idle", conversationId: channel.id,
      section: "Status" })),
    discussions: { open: 0, unread: 0, latest: null } }],
  });
  await fixtureJson(browser, "link-create", /\/api\/xmatrix\/spaces\/[^/]+\/page-links$/u, { link: {} }, { method: "POST" });
  await fixtureJson(browser, "co-writing", /\/pages\/p-relay\/co-writing$/u, { startedAt: NOW }, { method: "POST" });
  await fixtureJson(browser, "call-message", new RegExp(`/api/xmatrix/channels/${costs.id}/messages$`, "u"), { message: {
    messageId: "call-grok", channelId: costs.id, sequence: 1, body: "@grok:1 page:p-relay#status", sentAt: recent,
    reactions: [], annotations: [], attachments: [], from: E2E_USER_SENDER } }, { method: "POST" });
  // The Instance took the call and has answered it.
  await fixtureJson(browser, "call-invocations", `**/api/xmatrix/channels/${costs.id}/agent-launches/query`, { launches: [],
    rejections: [], executions: [{ id: "x-grok", executionId: "x-grok", revision: 2, sourceMessageId: "call-grok",
      sourceEntityVersion: 1, sourceInputVersion: 1, sourceBodyHash: "a".repeat(64), channelId: costs.id, runId: "r-grok",
      instanceId: "i-grok-Daily costs", state: "completed", inputDisposition: "submitted", startedAt: recent, updatedAt: recent,
      observedAt: recent, finishedAt: recent, runStatus: "idle", finalReply: { messageId: "grok-reply", committedAt: recent } }] });
  const editor = await openLivePage(browser);
  await editor.getByText("In progress").click();
  await browser.keyboard.press("End");
  await browser.keyboard.type(" @gro");

  // The menu tells the two grok:1 apart by their conversations, named as a channel is: `#` and its name, and says
  // which is busy; the free one comes first, since it answers sooner.
  const menu = browser.getByTestId("page-agent-menu");
  const options = menu.getByRole("option", { name: /grok:1/u });
  await expect(options).toHaveCount(2);
  await expect(options.nth(0)).toHaveText(/^grok:1# Surf lessons$/u);
  await expect(options.nth(1)).toHaveText(/^grok:1Busy# Daily costs$/u);
  await browser.screenshot({ path: test.info().outputPath("instance-menu.png") });
  await menu.getByRole("option", { name: /grok:1.*Daily costs/u }).click();

  // The call goes to that conversation only, and the page keeps which conversation it was: one chip, the Instance and
  // its conversation by name, never its id.
  await expect.poll(async () => (await fixtureRequestBodies(browser, "call-message"))[0]?.body)
    .toMatch(/^@grok:1 page:p-relay/u);
  await editor.getByText("none").click();
  const call = editor.getByRole("button", { name: /^@grok:1: Replied/u });
  await expect(call).toHaveText(/^@grok:1# Daily costs·Replied$/u);
  await expect(editor.getByTestId("channel-reference-chip")).toHaveCount(0);
  await expect(editor.getByText(costs.id)).toBeHidden();
  // Once it has answered, its `@` says so, and opens the reply: there is no conversation under the page to show it.
  await call.click();
  await expect(browser.getByRole("button", { name: "Open the reply" })).toBeVisible();
  await browser.screenshot({ path: test.info().outputPath("instance-called.png") });

  // Someone else reading the page, or this reader elsewhere, sees the same chip, with whether the Instance is free.
  await browser.evaluate(() => window.localStorage.clear());
  await browser.reload({ waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  const read = editor.getByTestId("page-instance-chip");
  await expect(read).toHaveText(/^@grok:1# Daily costs$/u);
  await expect(read).toHaveAttribute("aria-label", "Open @grok:1 in # Daily costs");
  await expect(read.locator(".app-mention-chip-status")).toHaveClass(/bg-amber-500/u);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

  for (const summary of ["Shipping the relay rewrite behind the v2 flag.", undefined]) {
    test(`the pages a conversation touches share the phone head ${summary ? "with" : "without"} a Summary`, async ({ page: browser }) => {
      await openChannelTouchingRelay(browser, summary);
      // One plaque, not a glass card stacked over a wood one.
      await expect(browser.getByTestId("conversation-page-cards")).toBeHidden();
      const plaque = browser.locator(".app-mobile-channel-about");
      await expect(plaque).toHaveCount(1);
      if (summary) await expect(plaque).toContainText("Shipping the relay rewrite");
      const chip = plaque.getByTestId("mobile-conversation-pages").getByRole("button", { name: "Relay" });
      await expect(chip).toBeVisible();
      const fill = await plaque.evaluate(element => getComputedStyle(element).backgroundColor);
      await expect(browser.locator(".app-topbar").first()).toHaveCSS("background-color", fill);
      await chip.click();
      await expect(browser.getByTestId("pages-view")).toBeVisible();
      await expect(browser).toHaveURL(/\/pages\?page=p-relay/u);
    });
  }

  test("History on a phone is the page with what changed since the last visit, its versions folded to a line above it", async ({ page: browser }) => {
    const editor = await openChangedPage(browser);
    // A phone opens on the list of pages.
    await browser.getByRole("button", { name: /^Relay/u }).click();
    // The page opens as it is, with nothing marked in it; History's button says it changed.
    await expect(editor).toContainText("Shipped this week");
    await expect(editor.locator("ins, del, [data-change]")).toHaveCount(0);
    await browser.getByRole("button", { name: "Version history, changed since your last visit" }).click();
    const version = browser.getByTestId("page-version");
    await expect(version.locator("del")).toHaveText("Planned for next");
    await expect(version.locator("ins")).toHaveText("Shipped this");
    // The versions are one line above the page, naming what is shown, until the reader opens them.
    const versions = browser.getByTestId("page-versions");
    await expect(versions.getByRole("button")).toHaveCount(1);
    await expect(versions).toContainText("Since your last visit");
    await browser.screenshot({ path: test.info().outputPath("pages-history-phone.png") });
    await versions.getByRole("button").click();
    await versions.getByRole("button", { name: /by Daniel$/u }).click();
    // Choosing one folds them again, and the page is that version.
    await expect(versions.getByRole("button")).toHaveCount(1);
    await expect(version).toContainText("Planned for next week");
    await expect(version.locator("ins, del")).toHaveCount(0);
    await browser.getByRole("button", { name: "Back to the page" }).click();
    await expect(editor).toContainText("Shipped this week");
    await expect(browser.getByTestId("page-history-new")).toHaveCount(0);
  });

  test("Replay on a phone keeps its controls at the bottom and its timeline as a rail at the edge", async ({ page: browser }) => {
    const editor = await openChangedPage(browser);
    await browser.getByRole("button", { name: /^Relay/u }).click();
    await expect(editor).toContainText("Shipped this week");
    await browser.getByTestId("page-replay").click();
    const stage = browser.getByTestId("page-replay-stage");
    await expect(stage).toContainText("As you left it");
    // The header keeps the way back; play, speed and whose change is playing sit at the bottom, within the screen.
    await expect(browser.getByRole("button", { name: "Back to the page" })).toBeInViewport();
    const dock = browser.getByTestId("page-rewind");
    await expect(dock.getByRole("slider", { name: "Replay speed" })).toBeInViewport();
    await expect(dock.getByRole("button", { name: /^(Pause|Resume)$/u })).toBeInViewport();
    const box = (await dock.boundingBox())!;
    const viewport = browser.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    await expect(dock).toContainText("claude:1", { timeout: 10_000 });
    // The timeline is the same upright line, a rail at the window's edge with dots and no words.
    const rail = browser.getByTestId("page-rewind-column");
    await expect(rail).toBeInViewport();
    await expect(rail).not.toContainText("As you left it");
    await browser.screenshot({ path: test.info().outputPath("pages-replay-phone.png") });
    await expect(stage).toHaveCount(0, { timeout: 30_000 });
  });

  test("co-writing starts with one tap on an Agent's face, and the reader stays on the page", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 390, height: 844 });
    await stubCoWriting(browser, "");
    await stubWriters(browser, ["claude", "codex"]);
    await fixtureChannelCreate(browser, "channel-create", { ...E2E_CHANNEL, name: "Co-writing Relay" }, { held: true });
    await expect(await openRelayOnPhone(browser, pageDocument(BODY))).toContainText("In progress");

    // The page's button is the face of the Agent the reader writes with, on glass.
    const call = browser.getByRole("button", { name: "Write with claude" });
    await expect(call.locator("img")).toHaveAttribute("src", /claude\.svg/u);
    await call.click();
    // Nothing to type: the reader picks who, and the Agent infers what.
    const picker = browser.getByTestId("page-write-with");
    await expect(picker.locator("textarea, input")).toHaveCount(0);
    await picker.getByRole("button", { name: "codex" }).click();

    await expect(browser.getByTestId("pages-view").locator("article").getByRole("status")).toHaveCount(0);
    await releaseFixture(browser, "channel-create");
    await expect.poll(async () => (await fixtureRequestBodies(browser, "write-message"))[0]?.body).toMatch(
      /^@codex You're co-writing page:p-relay with me live\./u);
    const writing = await fixtureCreatedChannelId(browser, "channel-create");
    expect((await fixtureRequestBodies(browser, "link-create"))[0]).toMatchObject({ conversationId: writing, pageId: "p-relay" });
    // The conversation co-writes the page live before its Agent is called, so the Agent joins the page when it starts.
    expect(await fixtureRequestBodies(browser, "co-writing")).toEqual([{ conversationId: writing, live: true }]);
    await expect(picker).toBeHidden();
    await expect(browser).not.toHaveURL(/conversation=/u);
    await expect(browser.getByRole("status")).toHaveText(/codex is starting/u);
    await browser.screenshot({ path: test.info().outputPath("co-writing-phone.png") });
    // The one picked is the one the button offers next time.
    await browser.reload({ waitUntil: "domcontentloaded" });
    await expect(browser.getByRole("button", { name: "Write with codex" })).toBeVisible();
  });

  test("an empty page being co-written asks for its first line and names who writes the next", async ({ page: browser }) => {
    await stubCoWriting(browser, "");
    await stubWriters(browser, ["claude"]);
    const editor = await openRelayOnPhone(browser, pageDocument(""));
    // Start co-writing as a reader does: a tap on the Agent's face, then the Agent.
    await browser.getByRole("button", { name: "Write with claude" }).click();
    await browser.getByTestId("page-write-with").getByRole("button", { name: "claude" }).click();
    await expect(editor.locator(".page-placeholder")).toHaveAttribute("data-placeholder",
      "Write the first line here. @claude writes the next.", { timeout: 20_000 });
  });

  test("a heading's one action is named in a menu, and Co-write starts on that section", async ({ page: browser }) => {
    await stubCoWriting(browser, "status");
    await stubWriters(browser, ["claude"]);
    const editor = await openRelayOnPhone(browser, pageDocument(BODY));
    const status = editor.locator("h2", { hasText: "Status" });
    await status.click();
    // No row of bare icons by the heading: one "⋯", whose menu names the action.
    await status.getByRole("button", { name: "Actions for Status" }).click();
    const menu = browser.getByRole("menu", { name: "Actions for Status" });
    await expect(menu.getByRole("menuitem")).toHaveText(["Co-write with claude"]);
    await browser.screenshot({ path: test.info().outputPath("pages-heading-menu-phone.png") });

    await menu.getByRole("menuitem", { name: "Co-write with claude" }).click();
    await expect(menu).toBeHidden();
    await expect.poll(async () => (await fixtureRequestBodies(browser, "write-message"))[0]?.body).toMatch(
      /^@claude You're co-writing page:p-relay \(section #status\) with me live\./u);
    expect((await fixtureRequestBodies(browser, "link-create"))[0]).toMatchObject({ blockId: "status" });
  });

  test("an Agent's suggestions are taken or left one change at a time, its face beside the change", async ({ page: browser }) => {
    await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
    await stubSuggestion(browser);
    const editor = await openRelayOnPhone(browser, pageDocument(SUGGEST_LIVE));
    const mark = browser.getByRole("toolbar", { name: /^claude:2 suggests this change/u });
    await expect(mark).toHaveAccessibleName(/1 of 4$/u);
    // Each change shows where it would land, and nothing is in the page until it is taken.
    await expect(editor.locator(".page-suggest-out.is-current")).toHaveText("Planned for next");
    await expect(editor.locator(".page-suggest-in.is-current")).toHaveText("Shipped this");
    await expect(editor.locator(".page-suggest-in.is-block")).toContainText("Late reviews");
    // The Agent writes the change out in the line, its face moving with the words at their height, and the
    // paragraph's words are marked in its colour; what to do with the change stands at the right edge beside
    // it, and nothing across the bottom.
    const face = editor.locator(".page-suggest-pen-face");
    await expect(face).toHaveAttribute("src", /claude\.svg/u);
    const marked = editor.locator(".page-suggest-ink").first();
    const [faceBox, wordsBox] = [(await face.boundingBox())!, (await editor.locator(".page-suggest-in.is-current").boundingBox())!];
    expect(Math.abs(faceBox.y + faceBox.height / 2 - (wordsBox.y + wordsBox.height / 2))).toBeLessThan(6);
    const take = mark.getByRole("button", { name: "Take this change" });
    const [takeBox, lineBox] = [(await take.boundingBox())!, (await marked.boundingBox())!];
    expect(takeBox.x + takeBox.width).toBeGreaterThan(393 - 12);
    expect(Math.abs(takeBox.y - lineBox.y)).toBeLessThan(24);
    // It keeps room at the edge beside the change, so neither the words nor the pen run under it.
    const [markBox, roomBox] = [(await mark.boundingBox())!,
      (await editor.locator(".page-edge-room.is-suggestion").boundingBox())!];
    expect(roomBox.x).toBeLessThanOrEqual(markBox.x);
    expect(roomBox.y + roomBox.height).toBeGreaterThanOrEqual(markBox.y + markBox.height - 2);
    expect(faceBox.x + faceBox.width).toBeLessThanOrEqual(markBox.x);
    await browser.screenshot({ path: test.info().outputPath("pages-suggestions-phone.png") });

    await mark.getByRole("button", { name: "Take this change" }).click();
    await expect(mark).toHaveAccessibleName(/1 of 3$/u);
    await expect(editor.locator("p", { hasText: "Shipped this week." })).toHaveCount(1);
    await mark.getByRole("button", { name: "Leave this change" }).click();
    await expect(mark).toHaveAccessibleName(/1 of 2$/u);
    await mark.getByRole("button", { name: "Take this change" }).click();
    await mark.getByRole("button", { name: "Take this change" }).click();
    // All taken or left: the suggestion stops waiting, and the page has what was taken.
    await expect(mark).toBeHidden();
    await expect.poll(async () => fixtureRequestBodies(browser, "suggestion-review")).toEqual([{ through: 5 }]);
    await expect(editor).toContainText("Late reviews");
    await expect(editor).toContainText("DNS is ready.");
    await expect(editor).not.toContainText("drain the queue");
  });

  test("an Agent on the page is its face at the right edge, not again on its section's heading", async ({ page: browser }) => {
    const plan = { ...E2E_CHANNEL, id: "channel-plan", name: "Plan the move" };
    await stubPages(browser, [page("p-relay", null, "Relay", "V")], [E2E_CHANNEL, plan]);
    const talk = (conversationId: string, name: string, agent: { instanceId: string; name: string; harness: string }) => ({
      conversationId, name, activityAt: NOW, headSequence: 1, readSequence: 1, lastMessage: null,
      agents: [{ ...agent, status: "busy" }] });
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
      links: [E2E_CHANNEL.id, plan.id].map((conversationId) => ({ linkId: `l-${conversationId}`, conversationId,
        pageId: "p-relay", blockId: "notes", source: "edit", createdAt: NOW, lastSeenAt: NOW })),
      conversations: [talk(E2E_CHANNEL.id, E2E_CHANNEL.name, { instanceId: "i-claude", name: "claude:2", harness: "claude" }),
        talk(plan.id, plan.name, { instanceId: "i-codex", name: "codex:1", harness: "codex" })],
    });
    await stubClaudeWritingNotes(browser);
    const editor = await openRelayOnPhone(browser, pageDocument(BODY));
    await expect(browser.getByTestId("page-pens").getByRole("button", { name: "claude:2 is writing" })).toBeVisible();
    // The heading keeps only the Agent working on the section from a conversation, off the page.
    const working = editor.locator("h2", { hasText: "Notes" }).locator(".page-section-working");
    await expect(working).toHaveCount(1);
    await expect(working).toHaveAttribute("title", "codex:1 · Working · in Plan the move");
  });

  test("an Agent writing out of view waits at the right edge, pointing the way, and a tap goes to its line", async ({ page: browser }) => {
    const filler = Array.from({ length: 40 }, (_, index) => `Background paragraph ${index + 1}.`).join("\n\n");
    const server = pageDocument(`# Relay\n\n## Status\n\nIn progress\n\n${filler}\n\n## Notes\n\nnone\n`);
    const AGENT = 1_234_567;
    let push: (data: Uint8Array) => void = () => {};
    await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
    await stubClaudeWritingNotes(browser);
    const editor = await openRelayOnPhone(browser, server, { connect: (send) => { push = send; } });
    await expect(editor).toContainText("In progress");
    const own = server.clientID;
    server.clientID = AGENT;
    editPageMarkdown(server, (markdown) => markdown.replace("none", "none yet, shipping Friday"), "agent");
    server.clientID = own;
    push(awarenessFrom(server, AGENT, 1, { user: { name: "claude:2", color: "#7a5389", kind: "agent",
      conversationId: E2E_CHANNEL.id }, activity: "editing", block: "notes" }, "shipping Friday"));

    // Its face waits at the bottom of the right edge, pointing down to its line.
    const pens = browser.getByTestId("page-pens");
    const away = pens.getByRole("button", { name: "claude:2 is writing, below" });
    await expect(away).toBeInViewport();
    await expect(away.locator("img")).toHaveAttribute("src", /claude\.svg/u);
    const face = (await away.boundingBox())!;
    expect(face.x + face.width, "at the right edge").toBeGreaterThan(393 - 8);
    // It is not named twice: no edge pill for it, and no button to call another while it writes.
    await expect(browser.getByTestId("page-offscreen-below")).toHaveCount(0);
    await expect(browser.getByRole("button", { name: /^Write with/u })).toHaveCount(0);
    await browser.screenshot({ path: test.info().outputPath("pages-pen-away.png") });

    await away.click();
    const line = editor.getByText("none yet, shipping Friday");
    await expect(line).toBeInViewport();
    // Back beside its line, where it travels with the text.
    const beside = pens.getByRole("button", { name: "claude:2 is writing", exact: true });
    await expect.poll(async () => {
      const [face, text] = [(await beside.boundingBox())!, (await line.boundingBox())!];
      return Math.abs(face.y + face.height / 2 - (text.y + text.height / 2));
    }).toBeLessThan(16);
    await browser.screenshot({ path: test.info().outputPath("pages-pen-beside.png") });
    // Beside its line, a tap says what it is doing and opens the conversation it works from.
    await beside.click();
    const card = browser.getByTestId("page-write-with");
    await expect(card).toContainText("claude:2");
    await expect(card).toContainText("Notes");
    await card.getByRole("button", { name: "Conversation" }).click();
    await expect(browser).toHaveURL(new RegExp(`conversation=${E2E_CHANNEL.id}`, "u"));
  });
});

test("a page: reference in a message is a chip with preview that opens the page", async ({ page: browser }) => {
  const pageId = "0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e";
  const relay = page(pageId, null, "Relay", "V");
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(browser, "general-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{
      messageId: "m-page-ref", channelId: E2E_CHANNEL.id, sequence: 1,
      body: `Updated \`page:${pageId} (r6)\` per the plan.`,
      from: E2E_USER_SENDER, sentAt: NOW,
    }],
    hasMore: false,
  });
  await fixtureJson(browser, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u, {
    links: [],
  });
  await fixtureJson(browser, "page-doc", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${pageId}$`, "u"),
    editedPageDocument(relay, 6));
  await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [relay] });
  await browser.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });

  const chip = browser.getByTestId("page-reference-chip");
  await expect(chip).toContainText("Relay");
  await expect(chip).toContainText("r6");
  await chip.hover();
  const preview = browser.getByTestId("page-reference-preview");
  await expect(preview).toContainText("In progress");
  // It portals into the app root, where the theme lives: a styled panel
  // anchored under the chip, not bare text spread across the page.
  const panel = await preview.evaluate((element) => {
    const style = getComputedStyle(element);
    return { inApp: Boolean(element.closest(".xmatrix-app")), background: style.backgroundColor,
      border: style.borderTopWidth, radius: style.borderTopLeftRadius };
  });
  expect(panel.inApp).toBe(true);
  expect(panel.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(panel.border).toBe("1px");
  expect(panel.radius).toBe("16px");
  const chipBox = (await chip.boundingBox())!;
  const previewBox = (await preview.boundingBox())!;
  expect(previewBox.width).toBeLessThanOrEqual(320);
  expect(previewBox.y).toBeGreaterThanOrEqual(chipBox.y + chipBox.height);
  expect(Math.abs(previewBox.x - chipBox.x)).toBeLessThan(40);
  await chip.click();
  await expect(browser.getByTestId("pages-view")).toBeVisible();
  await expect(browser).toHaveURL(new RegExp(`/pages\\?page=${pageId}`, "u"));
});

test("an owner reviews the drafted pages, adjusts them and applies them", async ({ page: browser }) => {
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const pageTree = /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u;
  await fixtureJson(browser, "page-tree", pageTree, { pages: [] });
  const draftPage = (key: string, parentKey: string | null, title: string, sources: string[]) => ({
    key, parentKey, title, body: `# ${title}\n\nWhere ${title} stands.\n`, sources });
  const proposed = { spaceId: E2E_SPACE.id, state: "proposed", version: 1, report: null,
    drafter: { kind: "agent", id: "agent-1", label: "claude" },
    draft: { pages: [draftPage("company", null, "Company", ["c-general"]),
      draftPage("relay", "company", "Relay", ["c-relay"]), draftPage("standup", "company", "Standup", ["c-standup"])] },
    sources: [{ conversationId: "c-general", name: "general", closed: false },
      { conversationId: "c-relay", name: "relay", closed: true },
      { conversationId: "c-standup", name: "standup", closed: false }] };
  const report = { pages: 2, links: 2, restrictedPages: 1 };
  const migrationUrl = /\/api\/xmatrix\/spaces\/[^/]+\/page-migration$/u;
  await fixtureJson(browser, "migration-read", migrationUrl, proposed, { method: "GET" });
  await fixtureJson(browser, "migration-revise", /\/page-migration\/draft$/u, { ...proposed, version: 2 },
    { method: "PATCH" });
  await fixtureJson(browser, "migration-apply", /\/page-migration\/apply$/u, { ...proposed, state: "applied", version: 3, report },
    { method: "POST" });

  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  const review = browser.getByTestId("page-migration-review");
  await expect(review).toContainText("claude drafted these pages");
  await expect(review).toContainText("3 pages");
  await expect(review.getByLabel("restricted")).toHaveCount(1);
  // Dropping a parent shows its children where they will be published: moved up.
  const company = review.getByRole("listitem").filter({ has: browser.getByLabel("Title of Company") });
  const relay = review.getByRole("listitem").filter({ has: browser.getByLabel("Title of Relay") });
  await expect(relay).toHaveCSS("padding-left", "28px");
  await company.getByRole("checkbox").uncheck();
  await expect(relay).toHaveCSS("padding-left", "12px");
  await company.getByRole("checkbox").check();
  await review.getByRole("listitem").filter({ hasText: "standup" }).getByRole("checkbox").uncheck();
  await review.getByLabel("Title of Relay").fill("Relay service");
  await expect(review).toContainText("2 pages");
  await fixtureJson(browser, "page-tree-moved", pageTree, { pages: [page("p-company", null, "Company", "V")] });
  await fixtureJson(browser, "migration-applied", migrationUrl, { ...proposed, state: "applied", version: 3, report },
    { method: "GET" });
  await review.getByRole("button", { name: "Move to pages" }).click();

  const done = browser.getByTestId("page-migration-report");
  await expect(done).toContainText("2 pages · 2 conversation links · 1 restricted page");
  await done.getByRole("button", { name: "Open pages" }).click();
  await expect(browser.getByTestId("page-tree")).toContainText("Company");
  expect(await fixtureRequestBodies(browser, "migration-revise"))
    .toEqual([{ version: 1, drop: ["standup"], titles: { relay: "Relay service" } }]);
  expect(await fixtureRequestBodies(browser, "migration-apply")).toEqual([{ version: 2 }]);
});

test("an owner may start a Space's pages from a repository or a first page, and still review the move", async ({ page: browser }) => {
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const pageTree = /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u;
  await fixtureJson(browser, "page-tree", pageTree, { pages: [] });
  await fixtureJson(browser, "migration-read", /\/api\/xmatrix\/spaces\/[^/]+\/page-migration$/u,
    { spaceId: E2E_SPACE.id, state: "none", version: 0, drafter: null, draft: { pages: [] }, sources: [], report: null });
  await fixtureJson(browser, "import-repositories", /\/page-migration\/import\/repositories$/u,
    { repos: [{ value: "acme/widgets", private: false }], repoStatus: "authorized" });
  await fixtureJson(browser, "import-start", /\/page-migration\/import$/u, { conversationId: "c-import" },
    { method: "POST" });
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  await expect(browser.getByTestId("page-migration-review")).toContainText("Draft this Space's move to pages.");
  // Or it starts from one of the Space's GitHub repositories.
  const importing = browser.getByTestId("page-import");
  await importing.getByLabel("Repository").click();
  await importing.getByRole("option", { name: "acme/widgets" }).click();
  await importing.getByRole("button", { name: "Draft pages" }).click();
  await expect(importing).toContainText("An Agent is drafting pages from acme/widgets");
  await expect.poll(() => fixtureRequestBodies(browser, "import-start")).toEqual([{ repository: "acme/widgets" }]);

  await fixtureJson(browser, "page-tree-first", pageTree, { pages: [page("p-first", null, "First document", "V")] });
  await fixtureJson(browser, "page-create", pageTree, { page: page("p-first", null, "First document", "V") },
    { method: "POST" });
  // Its name is its document's first top-level heading.
  await fixtureJson(browser, "first-document", /\/pages\/p-first$/u, { page: { ...page("p-first", null, "First document", "V"),
    body: "# First document\n", revisionInfo: { revision: 1, kind: "edit", authors: [], conversationIds: [], createdAt: NOW } } },
  { method: "GET" });
  await browser.getByRole("button", { name: "Create the first page" }).click();
  // It opens on its title, the document's first line; the first letter typed there makes it.
  await expect(browser.getByTestId("page-title")).toHaveAttribute("data-placeholder", "Untitled");
  await expect(browser.getByTestId("page-editor").locator(".page-document")).toBeFocused();
  await browser.keyboard.type("First document");
  await expect.poll(async () => (await fixtureRequestBodies(browser, "page-create")).length).toBe(1);
  const [made] = await fixtureRequestBodies(browser, "page-create");
  expect(made).toMatchObject({ parentPageId: null });
  expect(startedMarkdown(made!.document)).toBe("# F\n");
  await expect(browser.getByTestId("page-migration-review")).toBeHidden();
  await expect(browser.getByTestId("pages-view")).toContainText("First document");
  // An owner publishes the page for anyone with the link.
  await fixtureJson(browser, "page-publish", /\/pages\/p-first\/publication$/u,
    { page: { ...page("p-first", null, "First document", "V"), publishedAt: NOW } }, { method: "PUT" });
  const sharing = { accessMode: "open", restrictedBy: null, people: [], guests: [], published: false };
  await fixtureJson(browser, "page-sharing", /\/pages\/p-first\/sharing$/u, { sharing }, { method: "GET" });
  await browser.getByTestId("pages-view").getByRole("button", { name: "Share" }).click();
  // Share drops from its button and says who reads the page now, the Space's own link beside them.
  const share = browser.getByTestId("page-share");
  await expect(share).toContainText("Everyone in this Space");
  await expect(share.getByRole("button", { name: "Copy link" })).toBeVisible();
  // A page is shared with an address outside the Space, which then reads it and nothing else.
  await fixtureJson(browser, "page-guests-add", /\/pages\/p-first\/guests$/u, { sharing: { ...sharing,
    guests: [{ email: "maya@acme.example", invitedAt: NOW, openedAt: null }] }, sent: ["maya@acme.example"], failed: [] },
  { method: "POST" });
  await share.getByLabel("Share with an email address").fill("Maya@Acme.example");
  await share.getByRole("button", { name: "Share", exact: true }).click();
  await expect.poll(async () => (await fixtureRequestBodies(browser, "page-guests-add")).map((body) => body.emails))
    .toEqual([["Maya@Acme.example"]]);
  await expect(share.getByTestId("page-share-guests")).toContainText("maya@acme.example");
  await expect(share.getByTestId("page-share-guests")).toContainText("Not opened yet");
  await fixtureJson(browser, "page-sharing", /\/pages\/p-first\/sharing$/u, { sharing: { ...sharing, published: true,
    guests: [{ email: "maya@acme.example", invitedAt: NOW, openedAt: null }] } }, { method: "GET" });
  await fixtureJson(browser, "page-tree-published", pageTree,
    { pages: [{ ...page("p-first", null, "First document", "V"), publishedAt: NOW }] }, { method: "GET" });
  await browser.getByRole("switch", { name: "Anyone with the link can read this page" }).click();
  await expect.poll(async () => fixtureRequestBodies(browser, "page-publish")).toEqual([{ published: true }]);
  // Once public, the public link stands under the switch that made it, with what that means said plainly.
  await expect(share.getByRole("link", { name: /\/p\/[^/]+\/p-first$/u })).toBeVisible();
  await expect(share.getByTestId("page-share-public-warning")).toContainText("anyone with the link sees this page");
  await expect(browser.getByRole("switch", { name: "Anyone with the link can read this page" })).toBeChecked();
  await browser.keyboard.press("Escape");
  await expect(share).toBeHidden();
  // Once an Agent drafts the move, the page says so until it is applied, however many pages exist.
  await fixtureJson(browser, "migration-proposed", /\/api\/xmatrix\/spaces\/[^/]+\/page-migration$/u,
    { spaceId: E2E_SPACE.id, state: "proposed", version: 1, drafter: null, draft: { pages: [] }, sources: [], report: null },
    { method: "GET" });
  await browser.reload({ waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  await browser.getByTestId("page-migration-notice").getByRole("button", { name: "Review" }).click();
  await expect(browser.getByTestId("page-migration-review")).toBeVisible();
});

const LAMBDA = "# Lambda Labs\n\n公司当前有三条业务线，每条都按“能独立经营”来设计。完整梳理见仓库 `docs/ARCHITECTURE.md`。\n\n| 业务线 | 是什么 |\n|---|---|\n| xMatrix | 人和 Agent 一起工作的协作系统：对话、Pages |\n| xaccelerator.io | AI 原生 3D 游戏世界引擎 |\n\n各业务线的子页面在本页下面，见 [路线图](https://xmatrix.sh/p/a/b)。\n\n## 怎么工作\n- 人只管说话；**Agent 执行**，并把现状写回页面。\n- 所有时间写 UTC 或带时区。\n\n> 引用一段\n\n---\n\n## 待决定\n- 见各业务线页面的“待决定”一节。\n";

test("a page is typed like Typora: the caret's line shows its markers", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Lambda Labs", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const server = pageDocument(LAMBDA);
  await servePageSession(browser, server);
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  const editor = browser.getByTestId("page-editor");
  await expect(editor).toContainText("怎么工作");
  const table = editor.locator("table");
  await expect(table).toBeVisible();
  await expect(table.locator("th")).toHaveText(["业务线", "是什么"]);
  await expect(editor).not.toContainText("|---|");
  await expect(editor.locator("ul > li")).toHaveCount(3);
  await expect(editor.getByText("路线图")).toBeVisible();
  await browser.screenshot({ path: test.info().outputPath("pages-preview.png") });

  // The caret's heading shows its marker. A table, a code span and a link elsewhere stay rendered.
  const title = editor.locator("h1", { hasText: "Lambda Labs" });
  await title.click();
  await expect(title.locator(".page-md-syntax")).toHaveText("# ");
  for (const width of [393, 1280]) {
    await browser.setViewportSize({ width, height: 852 });
    const markerFit = await title.evaluate((heading) => {
      const marker = heading.querySelector(".page-md-syntax");
      if (!marker) return null;
      const headingStyle = getComputedStyle(heading);
      const markerStyle = getComputedStyle(marker);
      // Nothing but the heading's own content sits on its row: no tools beside a title.
      const tools = heading.querySelectorAll(".page-heading-tools button").length;
      return {
        sameSize: markerStyle.fontSize === headingStyle.fontSize,
        sameFamily: markerStyle.fontFamily === headingStyle.fontFamily,
        tools,
      };
    });
    expect(markerFit?.sameSize, `the # uses the heading's size at ${width}`).toBe(true);
    expect(markerFit?.sameFamily, `the # uses the heading's font at ${width}`).toBe(true);
    if (width === 1280) expect(markerFit?.tools, "a desktop heading carries no tools").toBe(0);
    if (width === 1280) await expect(browser.getByTestId("page-title"), "the heading already is the title").toHaveCount(0);
  }
  await expect(editor).not.toContainText("|---|");
  await expect(editor).not.toContainText("`docs/");
  await expect(editor).not.toContainText("](https://");

  // In a table, that marker is gone and the table stays a table.
  await table.getByText("AI 原生 3D 游戏世界引擎").click();
  await expect(title.locator(".page-md-syntax")).toHaveCount(0);
  await expect(table).toBeVisible();
  await expect(editor).not.toContainText("|---|");

  const emphasis = editor.locator("li", { hasText: "Agent 执行" });
  await emphasis.locator("strong").click();
  await expect(emphasis.locator(".page-md-syntax").first()).toHaveText("**");
  await editor.getByText("路线图", { exact: true }).click();
  await expect(editor.locator(".page-md-syntax", { hasText: "](https://xmatrix.sh/p/a/b)" })).toBeVisible();
  await expect(emphasis.locator(".page-md-syntax")).toHaveCount(0);

  // Markdown typing and the insert menu make structure, and the session gets markdown.
  await editor.getByText("所有时间写").click({ clickCount: 3 });
  await expect(editor.locator(".page-document")).toBeFocused();
  await browser.keyboard.press("ArrowRight");
  const items = editor.locator("ul").first().locator("li");
  await browser.keyboard.press("Enter");
  await expect(items, "Enter starts a new item").toHaveCount(3);
  await browser.keyboard.press("Enter");
  await expect(items, "Enter on an empty item leaves the list").toHaveCount(2);
  await browser.keyboard.type("## Owners");
  await browser.keyboard.press("Enter");
  await browser.keyboard.type("/check");
  await expect(browser.getByTestId("page-insert-menu")).toContainText("Checklist");
  await browser.screenshot({ path: test.info().outputPath("pages-insert-menu.png") });
  await browser.keyboard.press("Enter");
  await browser.keyboard.type("Pick an owner for each line");
  await expect(editor.locator("h2", { hasText: "Owners" })).toBeVisible();
  await expect(editor.locator("li.page-task")).toHaveCount(1);
  await expect.poll(() => pageMarkdown(server)).toContain("## Owners\n\n- [ ] Pick an owner for each line");
  await browser.screenshot({ path: test.info().outputPath("pages-editing.png") });
});

test("a long page menu scrolls to commands below its first screen", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  const server = pageDocument(BODY);
  const editor = await openLivePage(browser, server);
  await editor.getByText("In progress", { exact: true }).click();
  await browser.keyboard.press("End");
  await browser.keyboard.press("Enter");
  await browser.keyboard.type("/");
  const menu = browser.getByTestId("page-insert-menu");
  const divider = menu.getByRole("option", { name: "Divider", exact: false });
  await expect(menu).toBeVisible();
  await expect.poll(() => menu.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  await expect(divider).not.toBeInViewport();
  await menu.hover();
  await browser.mouse.wheel(0, 600);
  // Assert user scrolling before click(): Playwright would otherwise scroll
  // the clipped option into view itself and conceal a non-scrollable menu.
  await expect.poll(() => menu.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(divider).toBeInViewport();
  await divider.click();
  await expect(editor.locator("hr")).toHaveCount(1);
  await expect.poll(() => pageMarkdown(server)).toContain("---");
});

test("a page: reference in a page's text is a chip with the page's title that opens it", async ({ page: browser }) => {
  const planId = "0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e";
  const unseenId = "11111111-2222-4333-8444-555555555555";
  await stubPages(browser, [page("p-relay", null, "Relay", "V"), page(planId, null, "Launch plan", "W")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await servePageSession(browser, pageDocument(
    `# Relay\n\nDates are in page:${planId}#status and \`page:${planId}\` names it.\n\nSee page:${unseenId} too.\n`));
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  const editor = browser.getByTestId("page-editor");
  const chip = editor.getByTestId("page-reference-chip").filter({ hasText: "Launch plan" });
  await expect(chip).toHaveText("Launch plan › status");
  // Code remains editable source; an unavailable prose reference still hides its locator.
  await expect(editor.locator(".page-reference-source")).toHaveCount(2);
  await expect(editor.locator(".page-reference-source:visible")).toHaveCount(0);
  await expect(editor.locator("code")).toHaveText(`page:${planId}`);
  await expect(editor.getByTestId("page-reference-chip").filter({ hasText: /^Page$/u })).toHaveCount(1);
  await expect.poll(() => editor.innerText()).not.toContain(unseenId);

  // `[[` on the page completes a page as in the composer, and the pick is a chip again.
  await editor.getByText("too.").click();
  await browser.keyboard.press("End");
  await browser.keyboard.type(" Next: [[Laun");
  await expect(browser.getByTestId("page-page-menu")).toContainText("Launch plan");
  await browser.keyboard.press("Enter");
  await expect(browser.getByTestId("page-page-menu")).toHaveCount(0);
  await expect(chip).toHaveCount(2);
  await expect(chip.nth(1)).toHaveText("Launch plan");

  await chip.first().click();
  await expect(browser).toHaveURL(new RegExp(`/pages\\?page=${planId}`, "u"));
});

/** Opens the page p-relay read over HTTP as `read`, whose live session syncs `live` only after `syncAfterMs`. */
async function openSyncingPage(browser: Page, read: string, live: string, syncAfterMs: number) {
  await fixtureJson(browser, "page-document", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay$/u, { page: {
    ...page("p-relay", null, "Relay", "V"), body: read,
    revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: NOW } } });
  await servePageSession(browser, pageDocument(live), { syncAfterMs });
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  return browser.getByTestId("page-preview");
}

test("a page shows its document at once, and the live editor takes over when its session syncs", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const preview = await openSyncingPage(browser, "# Relay\n\n| Area | State |\n|---|---|\n| Search | Next |\n",
    "# Relay\n\n| Area | State |\n|---|---|\n| Search | Shipped |\n", 3_000);
  await expect(preview.locator("table")).toContainText("Next");
  await expect(browser.getByTestId("page-editor")).toBeHidden();
  // The preview is drawn as the editor draws the page, so nothing moves when the editor takes its place.
  const boxes = (root: ReturnType<typeof browser.getByTestId>) => Promise.all(["h1", "table"].map((selector) =>
    root.locator(selector).first().boundingBox()));
  const before = await boxes(preview);

  await expect(preview).toBeHidden({ timeout: 10_000 });
  const editor = browser.getByTestId("page-editor");
  await expect(editor.locator("table")).toContainText("Shipped");
  const after = await boxes(editor);
  for (const [index, box] of before.entries()) {
    expect(Math.abs((after[index]?.y ?? 0) - (box?.y ?? -100)), "the page does not move").toBeLessThanOrEqual(1);
    expect(Math.abs((after[index]?.height ?? 0) - (box?.height ?? -100))).toBeLessThanOrEqual(1);
  }
});

test("⌘F on a page finds in that page: matches marked, Enter steps through them, Esc closes", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const editor = await openLivePage(browser, "# Relay\n\n## Status\n\nThe relay is next; the **relay** test waits\n\n## Notes\n\nRelay owners review\n");
  await expect(editor).toContainText("Relay owners review");

  await browser.keyboard.press("ControlOrMeta+f");
  const field = browser.getByTestId("page-find-input");
  await expect(field).toBeFocused();
  await expect(browser.locator("[data-workspace-search-input]")).toHaveCount(0);
  await field.fill("relay");
  const count = browser.getByTestId("page-find-count");
  await expect(count).toHaveText("1 of 4");
  const marked = () => browser.evaluate(() => [CSS.highlights.get("page-find")?.size ?? 0,
    CSS.highlights.get("page-find-current")?.size ?? 0]);
  expect(await marked()).toEqual([3, 1]);
  await field.press("Enter");
  await expect(count).toHaveText("2 of 4");
  await field.press("Shift+Enter");
  await field.press("Shift+Enter");
  await expect(count).toHaveText("4 of 4");
  await field.fill("nowhere");
  await expect(count).toHaveText("No matches");

  await field.press("Escape");
  await expect(field).toHaveCount(0);
  expect(await marked()).toEqual([0, 0]);
});

/** A change to the page, as its session tells everyone on it. */
function committed(headRevision: number): Uint8Array {
  const notice = encoding.createEncoder();
  encoding.writeVarUint(notice, 2);
  encoding.writeVarString(notice, JSON.stringify({ type: "committed", headRevision }));
  return encoding.toUint8Array(notice);
}

/**
 * Opens a page whose reader last read revision 2, written by Daniel, and that claude:1 has changed since in
 * three places: a line reworded, a paragraph added under it, and a new section.
 */
async function openChangedPage(browser: Page,
  before = "# Relay\n\n## Status\n\nPlanned for next week, after review\n\n## Notes\n\nnone\n",
  after = "# Relay\n\n## Status\n\nShipped this week, after review\n\nThe second region is next\n\n## Notes\n\nnone\n\n## Risks\n\nLate reviews\n") {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await fixtureJson(browser, "page-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/read$/u, { revision: 2 },
    { method: "GET" });
  await fixtureJson(browser, "page-mark-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/read$/u, { revision: 3 },
    { method: "PUT" });
  const revision = (n: number, author: Record<string, string>) => ({ revision: n, kind: "edit", authors: [author],
    conversationIds: n === 3 ? [E2E_CHANNEL.id] : [], basedOnRevision: n - 1,
    createdAt: new Date(Date.now() - (4 - n) * 3_600_000).toISOString() });
  const revisions = [revision(3, { kind: "agent", id: "a", label: "claude:1" }), revision(2, { kind: "user", id: "u-daniel", label: "Daniel" })];
  await fixtureJson(browser, "page-history", /\/pages\/p-relay\/history$/u, { revisions });
  for (const [n, body] of [[1, "# Relay\n"], [2, before], [3, after]] as const) {
    await fixtureJson(browser, `page-revision-${n}`, new RegExp(`/pages/p-relay\\?revision=${n}$`, "u"), { page: {
      ...page("p-relay", null, "Relay", "V"), body, revisionInfo: revisions.find((entry) => entry.revision === n) ?? revisions[1] } });
  }
  return openLivePage(browser, after);
}

test("a page opens as it is now, and History shows first what changed since its reader's last visit", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const editor = await openChangedPage(browser);
  // The page is as it is now: nothing in it is marked and nothing about its changes is laid over it.
  await expect(editor).toContainText("Shipped this week");
  await expect(editor.locator("ins, del, [data-change]")).toHaveCount(0);
  // Having it open reads it, and History's button says it changed since the last visit.
  await expect.poll(async () => await fixtureRequestBodies(browser, "page-mark-read")).toContainEqual({ revision: 3 });
  const history = browser.getByRole("button", { name: "Version history, changed since your last visit" });
  await expect(history.getByTestId("page-history-new")).toBeVisible();
  const title = (await editor.locator("h1").boundingBox())!;
  await browser.screenshot({ path: test.info().outputPath("pages-changed-since-last-visit.png") });

  // History is the same page, where it stood, with what changed since marked in its text: the reworded line
  // word by word, the new paragraph and the new section whole.
  await history.click();
  const versions = browser.getByTestId("page-versions");
  await expect(versions.getByRole("button", { name: /^Since your last visit/u })).toHaveAttribute("aria-pressed", "true");
  const version = browser.getByTestId("page-version");
  await expect(version.locator('[data-change="edited"]')).toHaveText("Planned for next Shipped this week, after review");
  await expect(version.locator("del")).toHaveText("Planned for next");
  await expect(version.locator("ins")).toHaveText("Shipped this");
  await expect(version.locator("ins")).toHaveCSS("text-decoration-line", "underline");
  await expect(version.locator('[data-change="added"]')).toHaveText(["The second region is next", "Risks", "Late reviews"]);
  await expect(version.locator('[data-change="added"]').first()).toHaveCSS("text-decoration-line", "none");
  const sameTitle = (await version.locator("h1").boundingBox())!;
  expect(Math.abs(sameTitle.x - title.x), "the text stands where the page's stood").toBeLessThanOrEqual(1);
  expect(Math.abs(sameTitle.y - title.y)).toBeLessThanOrEqual(1);
  // Lines changed next to each other are barred once in the margin, left of the text: the reworded line and the
  // new paragraph under it are one bar, the new Risks section another, the unchanged Notes parts them.
  const bars = browser.getByTestId("page-version-gutter").locator(".page-version-bar");
  await expect(bars).toHaveCount(2);
  const [first, reworded, added] = [(await bars.first().boundingBox())!,
    (await version.getByText("Shipped this").boundingBox())!, (await version.getByText("The second region is next").boundingBox())!];
  expect(first.x + first.width).toBeLessThan(reworded.x);
  expect(first.y).toBeLessThanOrEqual(reworded.y + reworded.height / 2);
  expect(first.y + first.height).toBeGreaterThanOrEqual(added.y + added.height / 2);
  // What is shown names the sections it changed.
  await expect(browser.getByTestId("page-version-sections").getByRole("button")).toHaveText(["Status", "Risks"]);
  await expect(browser.getByTestId("page-controls")).not.toContainText("Share");
  await browser.screenshot({ path: test.info().outputPath("pages-history-since-last-visit.png") });

  // One version shows what it alone changed; unmarked, it reads as it was, and can be put back.
  await versions.getByRole("button", { name: /by Daniel$/u }).click();
  await expect(version.locator('[data-change="added"]')).toHaveText(["Status", "Planned for next week, after review", "Notes", "none"]);
  await versions.getByRole("switch", { name: "Show changes" }).click();
  await expect(version).toContainText("Planned for next week, after review");
  await expect(version.locator("ins, del, [data-change]")).toHaveCount(0);
  await expect(bars).toHaveCount(0);
  await expect(browser.getByRole("button", { name: "Restore this version" })).toBeVisible();

  // Escape is the way back to the page as it is now; what was new has been looked at.
  await browser.keyboard.press("Escape");
  await expect(editor).toContainText("Shipped this week");
  await expect(browser.getByTestId("page-history")).toHaveCount(0);
  await expect(browser.getByTestId("page-history-new")).toHaveCount(0);
});

test("Replay plays the page from its reader's last visit to now, can pause, and ends on what changed", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const editor = await openChangedPage(browser);
  await expect(editor).toContainText("Shipped this week");
  await browser.getByTestId("page-replay").click();
  const stage = browser.getByTestId("page-replay-stage");
  // It starts from the version the reader last saw, drawn as the page draws it.
  await expect(stage).toContainText("As you left it");
  await expect(stage.locator(".page-document")).toContainText("Planned for next week, after review");
  // The upright timeline runs from the last visit, at the bottom, to the change since.
  const column = browser.getByTestId("page-rewind-column");
  await expect(column).toContainText("As you left it");
  await expect(column).toContainText("claude:1");
  // The timeline stays on screen while the page scrolls: it is pinned beside the text.
  await expect(column.locator("xpath=..")).toHaveCSS("position", "sticky");
  // Each version is played by its author: its caret carries their name and the version's time.
  await expect(stage.getByText(/^claude:1 · \d{1,2}:\d{2}/u)).toBeVisible({ timeout: 10_000 });
  const control = browser.getByTestId("page-rewind").getByRole("button", { name: /^(Pause|Resume)$/u });
  // The space bar pauses it and plays it again, as in a video player.
  await browser.keyboard.press("Space");
  await expect(stage).toContainText("Paused");
  await expect(control).toHaveAttribute("aria-label", "Resume");
  await browser.keyboard.press("Space");
  await expect(stage).not.toContainText("Paused");
  await control.click();
  await expect(stage).toContainText("Paused");
  // The reader sets one even rate, in characters a second, from very slow on the left to very fast on the right.
  const speed = browser.getByRole("slider", { name: "Replay speed" });
  const shown = browser.getByTestId("page-rewind-speed-value");
  await expect(shown).toHaveText("12 chars/s");
  await speed.fill("2");
  await expect(shown).toHaveText("4 chars/s");
  await expect(speed).toHaveAttribute("aria-valuetext", "4 chars/s");
  await speed.fill("7");
  await expect(shown).toHaveText("128 chars/s");
  await control.click();
  await expect(stage).not.toContainText("Paused");
  // When it has played every version it ends on History's view of what changed since the last visit.
  await expect(stage).toHaveCount(0, { timeout: 30_000 });
  const version = browser.getByTestId("page-version");
  await expect(version.locator('[data-change="added"]')).toHaveText(["The second region is next", "Risks", "Late reviews"]);
});

test("Replay brings each version's change into view on a long page", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const body = Array.from({ length: 60 }, (_, n) => `Line ${n + 1} of the page`).join("\n\n");
  await openChangedPage(browser, `# Relay\n\n${body}\n\n## End\n\nThe old ending stays\n`,
    `# Relay\n\n${body}\n\n## End\n\nThe new ending, written overnight, stays\n`);
  await browser.getByTestId("page-replay").click();
  const stage = browser.getByTestId("page-replay-stage");
  await expect(stage).toContainText("As you left it");
  // The change is sixty lines down; the replay scrolls to it when that version plays.
  const changed = stage.locator('[data-change="edited"]');
  await expect(changed).toBeInViewport({ timeout: 10_000 });
});

test("what changes while its reader watches is read, and coming back to the page's tab what it became meanwhile is new", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await fixtureJson(browser, "page-mark-read", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/read$/u, { revision: 3 },
    { method: "PUT" });
  let push: (data: Uint8Array) => void = () => {};
  const editor = await openLivePage(browser, BODY, { connect: (send) => { push = send; } });
  await expect(editor).toContainText("In progress");
  const read = async () => (await fixtureRequestBodies(browser, "page-mark-read")).map((body) => body.revision);
  const fresh = browser.getByTestId("page-history-new");
  // Read to its head when it opened, the page has nothing new; a change that arrives in front of them is read.
  push(committed(4));
  await expect.poll(read).toContain(4);
  await expect(fresh).toHaveCount(0);
  // Away from its tab, nothing is read.
  const show = (state: "hidden" | "visible") => browser.evaluate((to) => {
    Object.defineProperty(window.document, "visibilityState", { configurable: true, get: () => to });
    window.document.dispatchEvent(new Event("visibilitychange"));
  }, state);
  await show("hidden");
  push(committed(5));
  await browser.waitForTimeout(400);
  expect(await read()).not.toContain(5);
  // Back, what the page became meanwhile is new, and is read from now on.
  await show("visible");
  await expect(fresh).toBeVisible();
  await expect.poll(read).toContain(5);
});

test("an editor that meets a Hub still keeping pages as text waits instead of showing an empty page", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-live", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/live$/u, {
    protocol: "xmatrix-page-v1.ticket", socketPath: "/ws/pages/space-personal/p-relay", canEdit: true, headRevision: 3,
  });
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await fixtureJson(browser, "page-document", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay$/u, { page: {
    ...page("p-relay", null, "Relay", "V"), body: BODY,
    revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: NOW } } });
  let sockets = 0;
  await browser.routeWebSocket(/\/ws\/pages\//u, () => { sockets++; });

  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  await expect(browser.getByTestId("page-preview")).toContainText("In progress");
  await expect(browser.getByTestId("pages-view")).toContainText("Live editing is being updated");
  expect(sockets, "it never joins the old session").toBe(0);
});

test("a passage selected with the mouse stays in the page: the menu offers a comment, a click opens it", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const editor = await openLivePage(browser);
  // A drag that ends past the text's edge, outside the editor, selects as one within it.
  const drag = async () => {
    const passage = editor.getByText("In progress", { exact: true });
    // Raw mouse coordinates do not get locator actionability checks. Let the
    // target land before measuring, including after the comment box closes.
    await passage.hover();
    const line = (await passage.boundingBox())!;
    const text = (await editor.locator(".page-document").boundingBox())!;
    await browser.mouse.move(line.x + 1, line.y + line.height / 2);
    await browser.mouse.down();
    await browser.mouse.move(text.x + text.width + 12, line.y + line.height / 2, { steps: 8 });
    await browser.mouse.up();
  };
  await drag();
  const box = browser.getByTestId("page-comment-box");
  const comment = browser.getByTestId("page-selection-menu").getByRole("button", { name: "Comment" });
  await expect(comment).toBeVisible();
  // Past the old delay the box still has not opened: the selection may be for editing, and the caret stays put.
  await browser.waitForTimeout(400);
  await expect(box).toHaveCount(0);
  await expect(editor.locator(".page-document")).toBeFocused();
  await comment.click();
  await expect(box.getByRole("textbox", { name: "Comment" })).toBeFocused();
  await expect(editor.locator(".page-discussion")).toHaveText("In progress");
  await browser.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  // Selected again, typing edits the passage.
  await browser.keyboard.press("ArrowRight");
  await drag();
  await browser.keyboard.type("Underway");
  await expect(editor.getByText("Underway", { exact: true })).toBeVisible();
  await expect(box).toHaveCount(0);
});

test("a drag that starts in code or bold text selects the passage, its markdown markers held until the button is up", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const editor = await openLivePage(browser,
    "# Relay\n\n## Status\n\n`past_due` has a grace week.\n\n## Notes\n\n**Seats** are paid by people.\n");
  const box = browser.getByTestId("page-comment-box");
  for (const [start, marker, passage] of [["code", "`", "ast_due has a grace week."], ["strong", "**", "eats are paid by people."]] as const) {
    const from = (await editor.locator(start).boundingBox())!;
    const line = (await editor.locator("p", { has: browser.locator(start) }).boundingBox())!;
    const y = from.y + from.height / 2;
    await browser.mouse.move(from.x + 12, y);
    await browser.mouse.down();
    await browser.mouse.move(from.x + 40, y, { steps: 4 });
    // Drawn under the pointer, the markers would replace the text the drag is anchored in.
    await expect(editor.locator(".page-md-syntax", { hasText: marker })).toHaveCount(0);
    await browser.mouse.move(line.x + line.width - 2, y, { steps: 8 });
    await browser.mouse.up();
    await browser.getByTestId("page-selection-menu").getByRole("button", { name: "Comment" }).click();
    await expect(box.getByRole("textbox", { name: "Comment" })).toBeFocused();
    await expect.poll(async () => (await editor.locator(".page-discussion").allTextContents()).join("")).toBe(passage);
    await browser.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
  }
});

test("a drag selects the line under the pointer, wherever the caret was: nothing the caret shows moves the text", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1280, height: 720 });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const address = `https://example.com/${"long/path/".repeat(14)}end`;
  const filler = (from: number) => Array.from({ length: 12 }, (_, index) => `Filler line ${from + index}.`).join("\n\n");
  const editor = await openLivePage(browser, `# Relay\n\n## Status\n\n${filler(1)}\n\nSee [the guide](${address}) for the rollout.\n\n` +
    `Under the link.\n\n\`\`\`\ncode one\n\`\`\`\n\nUnder the code.\n\n| Area | State |\n|---|---|\n| Search | Shipped |\n| Billing | Planned |\n\n` +
    `Under the table.\n\n${filler(13)}\n`);
  const top = (text: string) => editor.locator("p, td", { hasText: text }).first().evaluate((node) => node.getBoundingClientRect().top);
  const selected = () => browser.evaluate(() => window.getSelection()?.toString() ?? "");
  // Presses on `text`, drags along its line and lets go; where the line stood is where it stays.
  const drag = async (text: string, by: number) => {
    const line = (await editor.locator("p, td", { hasText: text }).first().boundingBox())!;
    const y = line.y + line.height / 2;
    const before = await top(text);
    await browser.mouse.move(line.x + 2, y);
    await browser.mouse.down();
    expect(await top(text), `pressing on "${text}" leaves it under the pointer`).toBe(before);
    await browser.mouse.move(line.x + by, y, { steps: 6 });
    await browser.mouse.up();
    const passage = await selected();
    expect(passage.length > 2 && text.startsWith(passage), `"${passage}" is from "${text}"`).toBe(true);
    // Scrolling lands on whole pixels.
    await expect.poll(async () => Math.abs(await top(text) - before) < 1, `"${text}" stays under the pointer once the button is up`)
      .toBe(true);
    await browser.keyboard.press("Escape");
  };
  // Room to scroll either way, as on a long page.
  await editor.getByText("Under the code.").evaluate((node) => node.scrollIntoView({ block: "center" }));
  const guide = (await editor.locator("a", { hasText: "the guide" }).boundingBox())!;
  await browser.mouse.click(guide.x + 8, guide.y + guide.height / 2);
  await drag("Under the link.", 400);
  await editor.getByText("code one").click();
  await drag("Under the code.", 400);
  await drag("Billing", 30);
  await drag("Under the table.", 400);
});

for (const target of ["live", "mentioned", "edited", "uncatalogued", "edited-uncatalogued", "unavailable"] as const) {
  test(target === "unavailable" ? "a passage comment rejects an unavailable destination without creating a Channel"
    : `a passage comment continues its ${target} conversation without creating a Channel`, async ({ page: browser }) => {
    const editing = target.startsWith("edited");
    const unloaded = target.includes("uncatalogued") || target === "unavailable";
    await stubPages(browser, [page("p-relay", null, "Relay", "V")], unloaded ? [] : [E2E_CHANNEL]);
    if (unloaded) await fixtureRule(browser, { id: "comment-target", pattern: "**/channels/resolve", method: "POST",
      responder: { kind: "channelCatalog", channels: target === "unavailable" ? [] : [E2E_CHANNEL] } });
    await stubWriters(browser, ["grok"]);
    await stubPageConversation(browser, { ...E2E_CHANNEL, id: "unexpected-new-channel" },
      { linkId: "l-comment", blockId: "status" });
    await fixtureJson(browser, "comment-message", /\/api\/xmatrix\/channels\/[^/]+\/messages$/u, { message: {} },
      { method: "POST" });
    if (editing) {
      await fixtureJson(browser, "page-awareness", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/awareness(?:\?.*)?$/u, {
        pageId: "p-relay", headRevision: 3, blocks: [{ blockId: "status", present: [], discussions: [],
          updated: { revision: 3, authors: [], conversationIds: [E2E_CHANNEL.id], createdAt: NOW } }],
      });
    } else await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
      pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-grok", name: "grok:1", status: "busy",
        conversationId: E2E_CHANNEL.id, activity: "thinking", blockId: "status", harness: "grok" }] }],
    });
    await openLivePage(browser);
    await commentOn(browser, "In progress");
    const box = browser.getByTestId("page-comment-box");
    await expect(box.getByRole("textbox", { name: "Comment" })).toBeFocused();
    if (!editing && !unloaded) await expect(box).toContainText("grok:1");
    await browser.keyboard.type(target === "mentioned" ? "@grok Is this still accurate?" : "Is this still accurate?");
    await browser.keyboard.press("Enter");
    if (target === "unavailable") {
      await expect(browser.getByText(/This conversation is no longer available\./u)).toBeVisible();
      expect(await fixtureRequestBodies(browser, "comment-message")).toEqual([]);
      expect(await fixtureRequestBodies(browser, "channel-create")).toEqual([]);
      return;
    }
    const expected = editing ? "Is this still accurate?" : "@grok:1 Is this still accurate?";
    await expect.poll(async () => (await fixtureRequestRecords(browser, "comment-message"))
      .map((request) => ({ path: new URL(request.url).pathname, body: JSON.parse(request.body ?? "{}").body }))).toEqual([
      { path: `/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`, body: expect.stringContaining(`\n\n${expected}`) },
    ]);
    const [sent] = await fixtureRequestBodies(browser, "comment-message");
    expect(sent!.body).toMatch(/^> In progress\n\n— \[Relay › Status\]\([^)]*page=p-relay#status\)/u);
    expect(await fixtureRequestBodies(browser, "channel-create")).toEqual([]);
    await expect.poll(async () => (await fixtureRequestBodies(browser, "link-create"))[0]).toMatchObject({
      conversationId: E2E_CHANNEL.id, pageId: "p-relay", blockId: "status", anchor: { quote: "In progress" } });
    await expect(box).toHaveCount(0);
  });
}

test("a comment's @ lists the Agents the Space can start, as a conversation's composer does; a picked one starts a new discussion", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await stubWriters(browser, ["grok", "codex"]);
  // grok is at work on the page, so a comment naming nobody would go to it.
  await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
    pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-grok", name: "grok:1", status: "busy",
      conversationId: E2E_CHANNEL.id, activity: "thinking", blockId: "status", harness: "grok" }] }],
  });
  const discussion = { ...E2E_CHANNEL, name: "Check the numbers" };
  await stubPageConversation(browser, discussion, { linkId: "l-new", blockId: "status" });
  await fixtureChannelCreate(browser, "channel-create", discussion);
  await fixtureJson(browser, "comment-message", /\/api\/xmatrix\/channels\/[^/]+\/messages$/u, { message: {} },
    { method: "POST" });
  await openLivePage(browser);
  await commentOn(browser, "In progress");
  const box = browser.getByTestId("page-comment-box");
  await expect(box.getByRole("textbox", { name: "Comment" })).toBeFocused();
  await browser.keyboard.type("@cod");
  const candidate = box.getByRole("option").filter({ hasText: /^codex$/u });
  await expect(candidate).toHaveCount(1);
  await expect.poll(() => box.locator(".app-composer-box").evaluate((glass) => glass.getAnimations().length)).toBe(0);
  await browser.screenshot({ path: test.info().outputPath("pages-comment-mention.png") });
  await candidate.click();
  await browser.keyboard.type("check the numbers");
  await browser.keyboard.press("Enter");
  await expect.poll(async () => (await fixtureRequestBodies(browser, "channel-create")).length).toBe(1);
  await expect.poll(async () => (await fixtureRequestRecords(browser, "comment-message"))
    .map((request) => new URL(request.url).pathname)).toEqual([
    expect.stringMatching(new RegExp(`^/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"))]);
  const [sent] = await fixtureRequestBodies(browser, "comment-message");
  expect(sent!.body).toMatch(/^> In progress\n\n— \[Relay › Status\]\([^)]*\)\n\n@codex check the numbers$/u);
  const at = sent!.body.indexOf("@codex");
  expect(sent!.invocationSelections).toMatchObject({ schemaVersion: 1, sourceRevision: 1,
    selections: [{ start: at, end: at + 6, text: "@codex", target: { kind: "capability", harness: "codex" } }] });
});

test("selecting a passage opens a comment box beside it in the margin; sent, the comment is a discussion anchored there", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  const pageLinks = /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u;
  await fixtureJson(browser, "page-links", pageLinks, { links: [] });
  const discussion = { ...E2E_CHANNEL, name: "Is this still accurate?" };
  await stubPageConversation(browser, discussion, { linkId: "l-discuss", blockId: "status" });
  // The Hub is slow to create it.
  await fixtureChannelCreate(browser, "channel-create", discussion, { held: true });
  await fixtureJson(browser, "discuss-message", /\/api\/xmatrix\/channels\/[^/]+\/messages$/u, {
    message: {
      messageId: "m-discuss",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: "ok",
      sentAt: NOW,
      reactions: [],
      annotations: [],
      attachments: [],
      from: E2E_USER_SENDER,
    },
  }, { method: "POST" });
  const editor = await openLivePage(browser);
  await commentOn(browser, "In progress");
  // Its *Comment* opens the reply box in the margin, level with the passage, with the caret in it, the passage
  // marked.
  const box = browser.getByTestId("page-comment-box");
  await expect(box).toBeVisible();
  const [boxAt, passageAt] = [(await box.boundingBox())!, (await editor.getByText("In progress").boundingBox())!];
  expect(boxAt.x).toBeGreaterThan(passageAt.x + passageAt.width);
  expect(Math.abs(boxAt.y - passageAt.y)).toBeLessThan(24);
  await expect(box.getByRole("textbox", { name: "Comment" })).toBeFocused();
  await expect(browser.getByTestId("page-selection-menu")).toHaveCount(0);
  await expect(editor.locator(".page-discussion")).toHaveText("In progress");
  await browser.keyboard.type("Is this still accurate?");
  await browser.screenshot({ path: test.info().outputPath("pages-comment-box.png") });
  // A click anywhere else closes it, the passage no longer selected; what was typed comes back with the passage.
  await editor.getByText("none", { exact: true }).click();
  await expect(box).toHaveCount(0);
  await expect(editor.locator(".page-discussion")).toHaveCount(0);
  await commentOn(browser, "In progress");
  await expectDraft(box.getByRole("textbox", { name: "Comment" }), "Is this still accurate?");
  await browser.mouse.click(1100, 700);
  await expect(box).toHaveCount(0);
  await commentOn(browser, "In progress");
  await expectDraft(box.getByRole("textbox", { name: "Comment" }), "Is this still accurate?");
  await expect(box.getByRole("textbox", { name: "Comment" })).toBeFocused();
  await browser.keyboard.press("Enter");
  // Sent, the box goes and the page stays in front of the reader; nothing opens over it.
  await expect(box).toHaveCount(0);
  await expect(browser.getByTestId("page-conversation")).toHaveCount(0);
  await expect(editor.locator(".page-document"), "the caret is back in the page").toBeFocused();
  // The comment is on its card the moment it is sent, as a message in a conversation is, while the Hub is still
  // making the conversation.
  await expect(browser.getByTestId("page-margin-card").filter({ hasText: "Is this still accurate?" })).toBeVisible();
  // Its card and the passage's bubble come with the link.
  await fixtureJson(browser, "link-resolve", /\/page-links\/l-discuss\/resolution$/u, { link: {} }, { method: "PUT" });
  await releaseFixture(browser, "channel-create");
  const created = await fixtureCreatedChannelId(browser, "channel-create");
  await expect.poll(async () => (await fixtureRequestBodies(browser, "link-create"))[0]).toMatchObject({
    conversationId: created, pageId: "p-relay", blockId: "status", anchor: { quote: "In progress" } });
  expect((await fixtureRequestBodies(browser, "channel-create"))[0]!.name, "a discussion is named by what was written")
    .toBe("Is this still accurate?");
  // Its first message carries the passage, with a link back, and the comment, which names nobody: no Agent is at
  // work on the page, so xMatrix gives it to one.
  await expect.poll(async () => (await fixtureRequestBodies(browser, "discuss-message"))[0]?.body)
    .toMatch(/^> In progress\n\n— \[Relay › Status\]\([^)]*page=p-relay#status\)\n\n@auto Is this still accurate\?$/u);
  const [sent] = await fixtureRequestBodies(browser, "discuss-message");

  // The passage stays marked and its bubble opens the discussion, where the margin has no room.
  await browser.setViewportSize(E2E_DESKTOP_CONTEXT.viewport);
  const anchor = (await fixtureRequestBodies(browser, "link-create"))[0]!.anchor;
  await fixtureJson(browser, "page-links", pageLinks, { links: [{ linkId: "l-discuss", conversationId: E2E_CHANNEL.id,
    pageId: "p-relay", blockId: "status", source: "manual", createdAt: NOW, lastSeenAt: NOW, anchor, resolvedAt: null }] });
  await browser.reload();
  await expect(editor.locator(".page-discussion")).toHaveText("In progress");
  await expect(editor.getByRole("button", { name: `Open the discussion ${E2E_CHANNEL.name}` })).toBeVisible();
  await browser.screenshot({ path: test.info().outputPath("pages-discussion.png") });
  // Opened again where the margin has no room, it is docked and nothing heads it: its first message opens
  // with the passage and its link back.
  await fixtureJson(browser, "discussion-history", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/history**`, {
    messages: [{ messageId: "m-asked", channelId: E2E_CHANNEL.id, sequence: 1, body: String(sent!.body), sentAt: NOW,
      reactions: [], annotations: [], attachments: [], from: E2E_USER_SENDER }], hasMore: false, historyHeadSequence: 1 });
  await editor.getByRole("button", { name: `Open the discussion ${E2E_CHANNEL.name}` }).click();
  const thread = browser.getByTestId("page-conversation");
  const opening = thread.locator("[data-message-body='m-asked']");
  await expect(opening.locator("blockquote")).toHaveText("In progress");
  await expect(opening).toContainText("Is this still accurate?");
  await browser.screenshot({ path: test.info().outputPath("pages-discussion-docked.png") });
  // Opened with room in the margin, the passage heads its thread there and is not quoted again in it.
  await browser.getByRole("button", { name: "Close the conversation" }).click();
  await expect(thread).toBeHidden();
  await browser.setViewportSize({ width: 1600, height: 900 });
  await browser.getByTestId("page-margin").getByRole("button", { name: /^Open .* beside the page$/u }).first().click();
  await expect(opening).toHaveText("@auto Is this still accurate?");
  await expect(thread.locator("blockquote")).toHaveCount(0);
  await browser.screenshot({ path: test.info().outputPath("pages-discussion-thread.png") });
  await browser.setViewportSize(E2E_DESKTOP_CONTEXT.viewport);
  await browser.getByRole("button", { name: "Close the conversation" }).click();
  await expect(browser.getByTestId("page-conversation")).toBeHidden();
  // The section's conversations list it; clicking Resolve asks AI to summarize and crystallize into the page
  // instead of directly closing the link, while keeping a direct-close fallback once resolving.
  await editor.locator("h2", { hasText: "Status" }).getByRole("button", { name: "1 conversation about this section" }).click();
  const list = browser.getByTestId("page-conversations");
  await expect(list).toContainText("In progress");
  await list.getByRole("button", { name: "Resolve", exact: true }).click();
  await expect.poll(async () => (await fixtureRequestBodies(browser, "discuss-message"))[1]?.body)
    .toMatch(/^@auto 发起解决.*In progress.*page:p-relay#status.*link: l-discuss/u);
  expect(await fixtureRequestBodies(browser, "link-resolve")).toEqual([]);
  await expect(list.locator("[data-page-resolve-state='resolving']")).toContainText("结晶中…");
  await list.getByRole("button", { name: "直接关闭", exact: true }).click();
  await expect.poll(async () => fixtureRequestBodies(browser, "link-resolve")).toEqual([{ resolved: true }]);
});

test("a page's program is its code block, and joined under it is its flow: who was asked what, what they answered, and what it does next", async ({ page: browser }) => {
  const source = ['type verdict = Sound | Flawed(string)', 'let rec settle = (draft, round) =>',
    '  switch run(@grok, "Find where this design does not hold", ~about=draft, ~by=30m)->wait? {',
    '  | Sound => Answered(draft)',
    '  | Flawed(why) => settle(run(@claude, "Revise the design", ~about=draft, ~context=why, ~by=30m)->wait?, round + 1)',
    '  }', 'settle(run(@claude, "Draft a design for requests to people", ~by=30m)->wait?, 0)'].join("\n");
  const asked = (holder: string, text: string, change: Record<string, unknown> = {}) => ({ holder, text, askedAt: NOW, by: null,
    outcome: null, reply: null, settledAt: null, ...change });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const closes = new Date(Date.now() + 24 * 60_000 + 20_000).toISOString();
  // What the Hub reads off the program from here on: the request that is out, then each way the review can go.
  const step = (holder: string, text: string, change: Record<string, unknown> = {}) => ({ kind: "ask", verb: "run", holder, conditions: {},
    text, options: [], open: false, by: null, within: 30 * 60_000, main: "answered",
    otherwise: [{ when: "otherwise", steps: [{ kind: "end", failed: true, result: "" }] }], ...change });
  await fixtureJson(browser, "page-programs", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/programs$/u, { programs: [
    { name: "review", channelId: E2E_CHANNEL.id, state: "running", requests: [
      asked("@claude", "Draft a design for requests to people", { outcome: "answered", reply: "A card under the program", settledAt: NOW }),
      asked("@grok", "Find where this design does not hold", { outcome: "answered", reply: "Flawed(no owner when the person leaves)", settledAt: NOW }),
      asked("@claude", "Revise the design", { by: closes })],
    next: [step("@claude", "Revise the design", { open: true, by: closes, within: null }),
      step("@grok", "Find where this design does not hold", { main: "Sound", otherwise: [
        { when: "Flawed", steps: [step("@claude", "Revise the design"), { kind: "again", text: "Find where this design does not hold" }] },
        { when: "otherwise", steps: [{ kind: "end", failed: true, result: "" }] }] }),
      { kind: "end", failed: false, result: "the answer" }] },
    { name: "main", state: "not_started", problem: "1:1 this request is the program's last value, so nothing waits for it", requests: [], next: [] },
    { name: "done", channelId: E2E_CHANNEL.id, state: "completed", result: "ok", next: [],
      requests: [asked("@codex", "Reply with ok", { outcome: "broke", reply: "its turn ended without an answer", settledAt: NOW })] },
  ] }, { method: "GET" });
  const fence = (tag: string, code: string) => `\`\`\`${tag}\n${code}\n\`\`\`\n\n`;
  const editor = await openLivePage(browser, `# Relay\n\n${fence("norn run review", source)}${fence("norn run", 'run(@codex, "x")')}${
    fence("norn run done", 'ask(@codex, "Reply with ok")->wait')}${fence("norn", 'ask(@codex, "shown only")')}`);
  // The block stays code, in Norn's inks; its flow is joined under it: a row per request made, then what comes next.
  await expect(editor.locator("pre .hljs-title").first()).toHaveText("@grok");
  const programs = editor.locator(".page-program-steps");
  await expect(programs).toHaveCount(3);
  const rows = programs.first().locator(".program-flow > .program-flow-steps > .program-flow-step");
  await expect(rows.nth(1)).toHaveAttribute("data-state", "answered");
  await expect(rows.nth(1).locator(".program-flow-title")).toHaveText("grok");
  await expect(rows.nth(1).locator(".program-flow-note")).toHaveText("Flawed(no owner when the person leaves)");
  // The request that is out is where the program stands now; under it, each way it can end and where that leads.
  await expect(rows.nth(2)).toHaveAttribute("data-state", "now");
  await expect(rows.nth(2).locator("> .program-flow-body > .program-flow-head .program-flow-note")).toHaveText("working · 24 min left");
  await expect(rows.nth(2).locator(".program-flow-branch")).toHaveText("otherwiseStops without a result");
  const review = rows.nth(4);
  await expect(review.locator("> .program-flow-body > .program-flow-branch > .program-flow-when")).toHaveText(["Flawed", "otherwise"]);
  await expect(review.locator(".program-flow-step[data-kind=again]")).toHaveText("Back to “Find where this design does not hold”");
  // Under its own text the flow names each request by its first lines; a fallback that asks the same says so.
  await expect(review.locator("> .program-flow-body > .program-flow-text")).toHaveText("Find where this design does not hold");
  await expect(rows.last()).toHaveText("Ends with the answer");
  // A block that does not run as written says why, and marks where; a block tagged `norn` alone is only shown.
  const ended = (index: number) => programs.nth(index).locator(".program-flow-step[data-kind=ended]");
  await expect(ended(1)).toHaveAttribute("data-state", "problem");
  await expect(ended(1)).toContainText("last value");
  await expect(editor.locator(".page-program-wrong")).toHaveText("run");
  // A request that failed says how, and the program that went on says how it ended.
  await expect(programs.nth(2).locator(".program-flow-step[data-kind=ask]")).toHaveAttribute("data-state", "failed");
  await expect(ended(2)).toHaveText("ok");
  await browser.screenshot({ path: test.info().outputPath("pages-program-status.png") });
});


test("a page's conversations sit beside what they are about, and one opens there among the others", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const release = { ...E2E_CHANNEL, id: "channel-release", name: "Release notes" };
  const quiet = { ...E2E_CHANNEL, id: "channel-quiet", name: "Last month's notes" };
  const plan = { ...E2E_CHANNEL, id: "channel-plan", name: "Changelog wording" };
  await stubPages(browser, [page("p-relay", null, "Relay", "V")], [E2E_CHANNEL, release, quiet, plan]);
  // The listing names its Agent by its Instance, whose face is read.
  await fixtureFaces(browser, { "agent:i-1": "/agent-vendors/claude.svg" });
  const recent = new Date(Date.now() - 5 * 60_000).toISOString();
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [
      { linkId: "l-release", conversationId: release.id, pageId: "p-relay", blockId: "status", source: "edit",
        createdAt: NOW, lastSeenAt: recent },
      { linkId: "l-quiet", conversationId: quiet.id, pageId: "p-relay", blockId: "notes", source: "read",
        createdAt: NOW, lastSeenAt: NOW },
      { linkId: "l-plan", conversationId: plan.id, pageId: "p-relay", blockId: "notes", source: "manual",
        createdAt: NOW, lastSeenAt: recent },
    ],
    conversations: [
      { conversationId: release.id, name: release.name, activityAt: recent, headSequence: 4, readSequence: 4,
        lastMessage: { from: { kind: "agent", label: "claude:1" }, bodyPreview: "Drafted the notes; checking the changelog.",
          sentAt: recent },
        agents: [{ instanceId: "i-1", name: "claude:1", status: "busy" }] },
      { conversationId: quiet.id, name: quiet.name, activityAt: NOW, headSequence: 9, readSequence: 9,
        lastMessage: null, agents: [] },
      { conversationId: plan.id, name: plan.name, activityAt: recent, headSequence: 2, readSequence: 2,
        lastMessage: { from: { kind: "user", label: "Yiming Hu" }, bodyPreview: "Say what changed for users, not which files moved.",
          sentAt: recent }, agents: [] },
    ],
  });
  const said = (sequence: number, from: Record<string, unknown>, body: string) => ({ messageId: `release-${sequence}`,
    channelId: release.id, sequence, body, sentAt: recent, reactions: [], annotations: [], attachments: [], from });
  await fixtureJson(browser, "release-history", "**/api/xmatrix/channels/channel-release/history**", {
    messages: [
      said(1, E2E_USER_SENDER, "Draft the release notes for Status."),
      said(2, { kind: "agent", identityId: "agent:channel-release:1", agentId: "channel-release:1", userId: "owner-0",
        email: "", label: "claude:1", agentName: "claude", instanceId: "channel-release:1", channelInstanceId: "1",
        instanceLabel: "claude" }, "Drafted the notes; checking the changelog."),
    ],
    hasMore: false, historyHeadSequence: 2 });
  const editor = await openLivePage(browser);
  await expect(editor).toContainText("In progress");

  // A live conversation sits beside the section it is about, as a comment does in Google Docs.
  const cards = browser.getByTestId("page-margin").getByTestId("page-margin-card");
  await expect(cards).toHaveCount(2);
  const card = cards.filter({ hasText: "Release notes" });
  await expect(card).toContainText("claude:1");
  await expect(card).toContainText("Drafted the notes; checking the changelog.");
  // Its Agent is its Instance card at a comment's size: the vendor's face, whose status dot says it works.
  const instance = card.locator(".page-margin-instance");
  await expect(instance).toHaveText("claude:1");
  await expect(instance).toHaveAttribute("data-status", "busy");
  await expect(instance.locator(".identity-avatar-face img")).toHaveAttribute("src", /agent-vendors\/claude/u);
  const status = editor.locator("h2", { hasText: "Status" });
  await expect.poll(async () => Math.abs((await card.boundingBox())!.y - (await status.boundingBox())!.y),
    { message: "the card is level with its section's heading" }).toBeLessThan(4);
  // The Agent works in that conversation, not on the page, and the section says so.
  await expect(status.locator(".page-section-working")).toHaveAttribute("title", "claude:1 · Working · in Release notes");
  // A conversation gone quiet leaves the margin and the text; the header counts none of them.
  await expect(browser.getByTestId("pages-view").getByRole("button", { name: /conversations about this page/u }))
    .toHaveCount(0);
  await expect(editor).not.toContainText("quiet conversation");
  await browser.screenshot({ path: test.info().outputPath("pages-margin.png") });

  // Opening it keeps the page: the conversation expands in its card's place, as a comment does in
  // Google Docs, level with its section, and the page's other conversations stay beside the page.
  await card.click();
  await expect(browser).toHaveURL(/page=p-relay&conversation=channel-release/u);
  const open = browser.getByTestId("page-margin").getByTestId("page-margin-open");
  await expect(open).toContainText("Release notes");
  await expect(browser.locator(".app-global-bar")).toBeVisible();
  await expect(open.getByTestId("page-conversation")).toContainText("Drafted the notes; checking the changelog.");
  await expect(editor).toContainText("In progress");
  await expect.poll(async () => Math.abs((await open.boundingBox())!.y - (await status.boundingBox())!.y),
    { message: "the open conversation is level with its section's heading" }).toBeLessThan(4);
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Changelog wording");
  // A thread is as tall as what it says, not a column: two messages make a short card.
  await expect.poll(async () => (await open.boundingBox())!.height,
    { message: "the open thread is sized to its messages" }).toBeLessThan(320);
  await expect(open.getByText("Draft the release notes for Status.")).toBeVisible();
  await expect(open.getByText("Drafted the notes; checking the changelog.")).toBeVisible();
  // It lines up with the cards around it, and its text starts where theirs does.
  const [openBox, restBox] = [(await open.boundingBox())!, (await cards.boundingBox())!];
  expect(Math.abs(openBox.x - restBox.x)).toBeLessThan(1);
  expect(Math.abs(openBox.width - restBox.width)).toBeLessThan(1);
  const textX = async (text: import("@playwright/test").Locator) => (await text.boundingBox())!.x;
  expect(Math.abs(await textX(open.getByText("Draft the release notes for Status."))
    - await textX(cards.getByText("Say what changed for users, not which files moved.")))).toBeLessThan(1);
  // What an Agent is doing is on its card; the heading does not repeat it as an unlabeled mark.
  await expect(status.locator(".page-section-working")).toBeHidden();
  await browser.screenshot({ path: test.info().outputPath("pages-conversation-beside.png") });
  // Back closes it, and its card returns.
  await browser.goBack();
  await expect(open).toBeHidden();
  await expect(cards).toHaveCount(2);
  await expect(browser).toHaveURL(/page=p-relay$/u);
});

// The older margin tests carry Agents in page-links. A modern Instance report
// must update an already mounted card without a catalog or page-links refresh.
test("a page's linked conversation follows live Instance records", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const release = { ...E2E_CHANNEL, id: "channel-live-release", name: "Live release notes" };
  const instance = { id: `${release.id}:1`, channelId: release.id, channelInstanceId: "1",
    label: "codex:1", agentName: "codex", status: "busy", connectedAt: NOW, lastSeenAt: NOW,
    registration: { ownerUserId: "e2e-user", machineId: "machine", harness: "codex" },
    revision: { version: 1, sequence: 1 } };
  const socket = await routeHumanSocket(browser, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
  });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")],
    [E2E_CHANNEL, { ...release, memberPresence: {}, instanceRecords: [instance] }]);
  const recent = new Date().toISOString();
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [{ linkId: "l-live", conversationId: release.id, pageId: "p-relay", blockId: "status", source: "edit",
      createdAt: NOW, lastSeenAt: recent }],
    conversations: [{ conversationId: release.id, name: release.name, activityAt: recent,
      headSequence: 1, readSequence: 1, lastMessage: null, agents: [] }],
  });
  await openLivePage(browser);
  const card = browser.getByTestId("page-margin-card").filter({ hasText: release.name });
  const agent = card.locator(".page-margin-instance");
  await expect(agent).toHaveText("codex:1");
  await expect(agent).toHaveAttribute("data-status", "busy");
  await expect.poll(socket.connections).toBeGreaterThan(0);
  socket.send({ type: "instance_records", records: [{ ...instance, status: "idle",
    revision: { version: 1, sequence: 2 } }] });
  await expect(agent).toHaveAttribute("data-status", "idle");
  socket.send({ type: "instance_records", records: [{ ...instance, status: "offline",
    revision: { version: 1, sequence: 3 } }] });
  await expect(agent).toHaveCount(0);
});

test("a co-writing margin card displays a Page title instead of the system notice's locator", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const referencedId = "01234567-89ab-4cde-8fab-0123456789ab";
  const bodyPreview = `Co-writing page:${referencedId} live.`;
  const recent = new Date().toISOString();
  await stubPages(browser, [page("p-relay", null, "Relay", "V"),
    page(referencedId, null, "发布计划", "W")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [{ linkId: "l-writing", conversationId: E2E_CHANNEL.id, pageId: "p-relay", blockId: "status", source: "manual",
      createdAt: recent, lastSeenAt: recent }],
    conversations: [{ conversationId: E2E_CHANNEL.id, name: "Co-writing › 发布计划", activityAt: recent,
      headSequence: 1, readSequence: 1, agents: [],
      lastMessage: { from: { kind: "system", label: "xMatrix" }, bodyPreview, sentAt: recent } }],
  });
  await openLivePage(browser);
  const card = browser.getByTestId("page-margin").getByTestId("page-margin-card");
  await expect(card).toContainText("Co-writing 发布计划 live.");
  await expect(card).not.toContainText(referencedId);
  // The preview is text inside the card's own button, with no nested reference buttons.
  await expect(card.getByRole("button")).toHaveCount(0);
  await browser.screenshot({ path: test.info().outputPath("co-writing-readable-page-reference.png") });
});

test("a page's conversation missing from the loaded list is read while its card is rested on, and opens beside the page", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  // An older conversation: not among the conversations loaded, and its id's last group starts with "c".
  const older = { ...E2E_CHANNEL, id: "6f1d2a3b-4c5d-4e6f-8a9b-c0d1e2f3a4b5", name: "Older notes" };
  await stubPages(browser, [page("p-relay", null, "Relay", "V")], [E2E_CHANNEL]);
  await fixtureRule(browser, { id: "older-resolve", pattern: /\/api\/xmatrix\/channels\/resolve(?:\?.*)?$/u, method: "POST",
    responder: { kind: "channelCatalog", channels: [E2E_CHANNEL, older], held: true } });
  const recent = new Date(Date.now() - 5 * 60_000).toISOString();
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [{ linkId: "l-older", conversationId: older.id, pageId: "p-relay", blockId: "status", source: "edit",
      createdAt: NOW, lastSeenAt: recent }],
    conversations: [{ conversationId: older.id, name: older.name, activityAt: recent, headSequence: 1, readSequence: 1,
      lastMessage: { from: { kind: "user", label: "Yiming Hu" }, bodyPreview: "Keep the old plan.", sentAt: recent },
      agents: [] }],
  });
  await fixtureJson(browser, "older-history", `**/api/xmatrix/channels/${older.id}/history**`, {
    messages: [{ messageId: "older-1", channelId: older.id, sequence: 1, body: "Keep the old plan.", sentAt: recent,
      reactions: [], annotations: [], attachments: [], from: E2E_USER_SENDER }],
    hasMore: false, historyHeadSequence: 1 });
  await openLivePage(browser);
  const card = browser.getByTestId("page-margin").getByTestId("page-margin-card");
  await expect(card).toContainText("Keep the old plan.");

  // Resting on the card reads the conversation, before it is opened.
  await card.hover();
  await expect.poll(async () => (await fixtureRequestRecords(browser, "older-resolve"))
    .some((record) => record.body?.includes(older.id)), { message: "the conversation is read ahead" }).toBe(true);
  await releaseFixture(browser, "older-resolve");
  await card.click();
  const open = browser.getByTestId("page-margin").getByTestId("page-margin-open");
  await expect(open.getByTestId("page-conversation")).toContainText("Keep the old plan.");

  // Its link opens it beside the page from a cold start too: the id names it.
  await expect(browser).toHaveURL(new RegExp(`conversation=${older.id}`, "u"));
  await browser.goto(browser.url(), { waitUntil: "domcontentloaded" });
  await releaseFixture(browser, "older-resolve");
  await expect(browser.getByTestId("page-margin").getByTestId("page-margin-open").getByTestId("page-conversation"))
    .toContainText("Keep the old plan.");
});

test("a page's conversations stand beside its sections while the live session is still syncing", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const release = { ...E2E_CHANNEL, id: "channel-release", name: "Release notes" };
  await stubPages(browser, [page("p-relay", null, "Relay", "V")], [E2E_CHANNEL, release]);
  const recent = new Date(Date.now() - 5 * 60_000).toISOString();
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [{ linkId: "l-release", conversationId: release.id, pageId: "p-relay", blockId: "notes", source: "edit",
      createdAt: NOW, lastSeenAt: recent }],
    conversations: [{ conversationId: release.id, name: release.name, activityAt: recent, headSequence: 4, readSequence: 4,
      lastMessage: { from: { kind: "user", label: "Yiming Hu" }, bodyPreview: "Notes go out with the release.", sentAt: recent },
      agents: [] }],
  });
  const preview = await openSyncingPage(browser, BODY, BODY, 5_000);
  const card = browser.getByTestId("page-margin").getByTestId("page-margin-card");
  // The discussion is read with the page, not after its editor: it is beside the preview's section.
  await expect(card).toContainText("Notes go out with the release.");
  await expect(browser.getByTestId("page-editor")).toBeHidden();
  const notes = preview.locator("h2", { hasText: "Notes" });
  await expect.poll(async () => Math.abs((await card.boundingBox())!.y - (await notes.boundingBox())!.y),
    { message: "the card is level with its section's heading in the preview" }).toBeLessThan(4);
  // The editor takes over without moving it.
  await expect(preview).toBeHidden({ timeout: 10_000 });
  const heading = browser.getByTestId("page-editor").locator("h2", { hasText: "Notes" });
  await expect.poll(async () => Math.abs((await card.boundingBox())!.y - (await heading.boundingBox())!.y),
    { message: "the card stays level with its section in the editor" }).toBeLessThan(4);
});

test("a page with nothing new opens History on its newest version, with the conversation it came from", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const revision = (n: number) => ({ revision: n, kind: "edit", authors: [{ kind: "agent", id: "a", label: "claude:1" }],
    conversationIds: [E2E_CHANNEL.id], basedOnRevision: n - 1, createdAt: new Date().toISOString() });
  await fixtureJson(browser, "page-history", /\/pages\/p-relay\/history$/u, { revisions: [revision(3), revision(2)] });
  const body = (text: string) => ({ page: { ...page("p-relay", null, "Relay", "V"), body: text,
    revisionInfo: revision(3) } });
  await fixtureJson(browser, "revision-3", /\/pages\/p-relay\?revision=3$/u, body(BODY.replace("In progress", "Shipped")));
  await fixtureJson(browser, "revision-2", /\/pages\/p-relay\?revision=2$/u, body(BODY));
  await openLivePage(browser);
  // Read to its head, the page says nothing is new.
  await expect(browser.getByTestId("page-editor")).toContainText("In progress");
  await expect(browser.getByTestId("page-history-new")).toHaveCount(0);
  await browser.getByTestId("pages-view").getByRole("button", { name: "Version history" }).click();
  // As in Google Docs: versions grouped by day, each with its time and its editors in their colours, and the
  // newest open. A line rewritten past recognition is the old one struck out and the new one, each whole.
  const versions = browser.getByTestId("page-versions");
  await expect(versions.locator("h3")).toHaveText(["Today"]);
  await expect(versions.getByRole("button", { name: /^Since your last visit/u })).toHaveCount(0);
  await expect(versions.getByRole("button", { name: /by claude:1$/u })).toHaveCount(2);
  await expect(versions.getByRole("button", { name: /by claude:1$/u }).first()).toHaveAttribute("aria-pressed", "true");
  const version = browser.getByTestId("page-version");
  await expect(version.locator('[data-change="removed"]')).toHaveText("In progress");
  await expect(version.locator('[data-change="removed"]')).toHaveCSS("text-decoration-line", "line-through");
  await expect(version.locator('[data-change="added"]')).toHaveText("Shipped");
  await expect(versions).toContainText(`in ${E2E_CHANNEL.name}`);
  // The current version is the page already: there is nothing to put back.
  await expect(browser.getByRole("button", { name: "Restore this version" })).toHaveCount(0);
  await browser.screenshot({ path: test.info().outputPath("pages-version-history.png") });
});

test("paragraph attribution stays in the margin and selecting text leaves only discussion controls", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  // Daniel wrote the page; claude, in a conversation, wrote "In progress".
  const at = BODY.indexOf("In progress");
  const daniel = { kind: "user", id: "u-daniel", label: "Daniel" };
  const claude = { kind: "agent", id: "a", label: "claude:1" };
  const written = (n: number, author: typeof daniel, conversationIds: string[], hoursAgo: number) => ({ revision: n,
    kind: "edit", authors: [author], conversationIds, basedOnRevision: n - 1,
    createdAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString() });
  await fixtureJson(browser, "page-blame", /\/pages\/p-relay\/blame$/u, {
    pageId: "p-relay", revision: 3, body: BODY,
    runs: [at, 1, "In progress".length, 2, BODY.length - at - "In progress".length, 1],
    revisions: [written(1, daniel, [], 72), written(2, claude, [E2E_CHANNEL.id], 2)],
    conversations: [{ conversationId: E2E_CHANNEL.id, name: E2E_CHANNEL.name }],
  });
  // Their faces: Daniel's own picture, and the mark of the harness claude:1's Instance runs.
  await fixtureFaces(browser, { "user:u-daniel": "/role-avatars/default.svg", "agent:a": "/agent-vendors/claude.svg" });
  const live = pageDocument(BODY);
  let tellHead!: () => void;
  const headReady = new Promise<void>((resolve) => { tellHead = resolve; });
  const editor = await openLivePage(browser, live, { headReady });
  await expect(editor).toContainText("In progress");
  // Sync and the authoritative head notice are separate socket messages. Let
  // the editor paint first: attribution must not read under an unknown head
  // and then read that same revision again when its notice arrives.
  await browser.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  const readsBeforeHead = (await fixtureRequestRecords(browser, "page-blame")).length;
  tellHead();
  expect(readsBeforeHead).toBe(0);

  // Under the title, its authors by face and name, most words first, as a column's byline.
  const byline = browser.getByTestId("page-byline");
  await expect(byline).toHaveText("Danielclaude:1");
  await expect(byline.locator(".identity-avatar-face img").first()).toHaveAttribute("src", "/role-avatars/default.svg");
  const [titleBox, bylineBox] = [(await editor.locator("h1").first().boundingBox())!, (await byline.boundingBox())!];
  expect(bylineBox.y).toBeGreaterThan(titleBox.y + titleBox.height);
  expect(Math.abs(bylineBox.x - titleBox.x)).toBeLessThan(2);
  const firstLine = (await editor.locator("h1 + *").first().boundingBox())!;
  expect(firstLine.y).toBeGreaterThan(bylineBox.y + bylineBox.height);

  // Desktop left-margin author gutter stays pure paper at rest (opacity 0) and reveals on block hover.
  const pageGutter = browser.getByTestId("page-author-gutter-layer");
  await expect(pageGutter).toBeAttached();
  const pageGutterItems = pageGutter.getByTestId("block-author-gutter");
  await expect(pageGutterItems.first()).toBeAttached();
  expect(Number.parseFloat(await pageGutterItems.first().evaluate((el) => getComputedStyle(el).opacity))).toBe(0);

  await browser.screenshot({ path: test.info().outputPath("pages-byline.png") });

  // Resting on a paragraph names who wrote it, level with it in the margin, and reveals its left-gutter avatar.
  await editor.getByText("none", { exact: true }).hover();
  const revealedPageGutter = pageGutter.locator('[data-testid="block-author-gutter"][data-gutter-revealed="true"]');
  await expect(revealedPageGutter).toHaveCount(1);
  await expect.poll(async () => Number.parseFloat(await revealedPageGutter.evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
  const revealedGutterBox = (await revealedPageGutter.boundingBox())!;
  expect(revealedGutterBox.x + revealedGutterBox.width).toBeLessThanOrEqual(firstLine.x);
  const line = browser.getByTestId("page-blame-line");
  await expect(line).toContainText("Daniel");
  await expect(line).toContainText("3d ago");
  const [lineAt, noneAt] = [(await line.boundingBox())!, (await editor.getByText("none", { exact: true }).boundingBox())!];
  expect(lineAt.x).toBeGreaterThan(noneAt.x + noneAt.width);
  expect(Math.abs(lineAt.y - noneAt.y)).toBeLessThan(12);

  // Selecting text clears attribution and leaves the existing discussion controls available.
  await selectLine(browser, "In progress");
  await expect(line).toHaveCount(0);
  await expect(browser.getByTestId("page-selection-menu")).toBeVisible();
  // Wait beyond the old selection-note delay; selecting text must not add another overlay.
  await browser.waitForTimeout(400);
  await expect(browser.getByTestId("page-blame-note")).toHaveCount(0);
  await browser.screenshot({ path: test.info().outputPath("pages-selection-without-blame.png") });

  // Moving over the selected paragraph must not bring attribution back.
  await editor.getByText("In progress", { exact: true }).hover();
  await browser.waitForTimeout(700);
  await expect(line).toHaveCount(0);
  await expect(browser.getByTestId("page-blame-note")).toHaveCount(0);

  // Collapsing the selection restores the ordinary paragraph hover.
  await editor.getByText("none", { exact: true }).click();
  await editor.getByText("none", { exact: true }).hover();
  await expect(line).toContainText("Daniel");

  // A live edit can move or remove an author's words before there is a new saved revision.
  // Hovering must resolve against the document on screen, without another blame request.
  editPageMarkdown(live, () => BODY.replace("In progress", "Waiting for review. In progress"), "agent");
  await expect(editor).toContainText("Waiting for review. In progress");
  await byline.getByText("claude:1", { exact: true }).hover();
  await expect.poll(() => browser.evaluate(() =>
    [...(CSS.highlights.get("page-author") ?? [])].map((range) => range.toString()).join("")))
    .toBe("In progress");
  // The highlight must paint, including in the development server's CSS pipeline.
  await expect.poll(() => editor.evaluate((element) =>
    getComputedStyle(element, "::highlight(page-author)").backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  editPageMarkdown(live, () => BODY.replace("In progress", "Waiting for review."), "agent");
  await expect(editor).not.toContainText("In progress");
  await expect(byline).toHaveText("Daniel");
  await expect.poll(() => browser.evaluate(() => CSS.highlights.has("page-author"))).toBe(false);
  expect((await fixtureRequestRecords(browser, "page-blame")).length).toBe(1);
});

test("two people co-edit a page live: each sees the other's typing and cursor, and the session gets both", async ({ page: first, browser }) => {
  const server = pageDocument(BODY);
  const second = await browser.newContext({ ...E2E_DESKTOP_CONTEXT, baseURL: test.info().project.use.baseURL });
  const other = await second.newPage();
  try {
    for (const person of [first, other]) {
      await stubPages(person, [page("p-relay", null, "Relay", "V")]);
      await fixtureFaces(person, { "user:e2e-user": "/role-avatars/default.svg" });
      await fixtureJson(person, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
      await servePageSession(person, server);
      await person.goto("/app", { waitUntil: "domcontentloaded" });
      await openFirstPage(person);
      await expect(person.getByTestId("page-editor")).toContainText("In progress");
    }

    // Each types in a different section at the same time.
    await first.getByTestId("page-editor").getByText("In progress").click();
    await first.keyboard.press("End");
    await other.getByTestId("page-editor").getByText("none").click();
    await other.keyboard.press("End");
    await Promise.all([first.keyboard.type(" and on track"), other.keyboard.type(" so far")]);

    for (const person of [first, other]) {
      await expect(person.getByTestId("page-editor")).toContainText("In progress and on track");
      await expect(person.getByTestId("page-editor")).toContainText("none so far");
    }
    await expect.poll(() => pageMarkdown(server)).toContain("In progress and on track");
    await expect.poll(() => pageMarkdown(server)).toContain("none so far");
    // Each sees where the other is, with the unified pure solid 24px concentric avatar pill (zero legacy 6x6 square flag).
    await expect(first.locator(".ProseMirror-yjs-cursor")).toHaveCount(1);
    await expect(other.locator(".ProseMirror-yjs-cursor")).toHaveCount(1);
    await expect(first.locator(".ProseMirror-yjs-cursor")).toContainText("E2E Tester");
    const pageCursorGeom = await first.locator(".ProseMirror-yjs-cursor").evaluate((cursor) => {
      const flag = cursor.querySelector<HTMLElement>(".ProseMirror-yjs-cursor-label")!;
      const avatar = flag.querySelector<HTMLElement>('[data-cursor-avatar="true"]')!;
      const cursorStyle = getComputedStyle(cursor);
      const beforeStyle = getComputedStyle(cursor, "::before");
      const flagStyle = getComputedStyle(flag);
      const flagRect = flag.getBoundingClientRect();
      const avatarRect = avatar.getBoundingClientRect();
      const arcCenterX = flagRect.left + flagRect.height / 2;
      const arcCenterY = flagRect.top + flagRect.height / 2;
      const avatarCenterX = avatarRect.left + avatarRect.width / 2;
      const avatarCenterY = avatarRect.top + avatarRect.height / 2;
      return {
        borderLeftWidth: cursorStyle.borderLeftWidth,
        beforeContent: beforeStyle.content,
        flagHeight: flagRect.height,
        flagColor: flagStyle.color,
        avatarWidth: avatarRect.width,
        avatarHeight: avatarRect.height,
        avatarFirstChild: flag.firstElementChild === avatar,
        dx: Math.abs(avatarCenterX - arcCenterX),
        dy: Math.abs(avatarCenterY - arcCenterY),
      };
    });
    // Chromium floors CSS border-width to whole device pixels (`2px` at 1x DPR, `2.5px` at 2x DPR).
    expect(Number.parseFloat(pageCursorGeom.borderLeftWidth)).toBeGreaterThanOrEqual(2);
    expect(Number.parseFloat(pageCursorGeom.borderLeftWidth)).toBeLessThanOrEqual(2.5);
    expect(pageCursorGeom.beforeContent).toBe("none");
    expect(Math.abs(pageCursorGeom.flagHeight - 24)).toBeLessThanOrEqual(1);
    expect(pageCursorGeom.flagColor).toBe("rgb(255, 255, 255)");
    expect(Math.abs(pageCursorGeom.avatarWidth - 20)).toBeLessThanOrEqual(1);
    expect(Math.abs(pageCursorGeom.avatarHeight - 20)).toBeLessThanOrEqual(1);
    expect(pageCursorGeom.avatarFirstChild).toBe(true);
    expect(pageCursorGeom.dx).toBeLessThanOrEqual(0.75);
    expect(pageCursorGeom.dy).toBeLessThanOrEqual(0.75);

    // The local human editor ALSO renders the exact same 2.5px solid bar + 24px concentric avatar pill.
    const localPageCursor = first.getByTestId("page-editor").locator('[data-local-human-cursor="true"]');
    await expect(localPageCursor).toBeVisible();
    await expect(localPageCursor.locator('[data-local-human-cursor-bar="true"]')).toBeVisible();
    await expect(localPageCursor.locator('[data-local-human-cursor-flag="true"]')).toContainText("E2E Tester");
    await expect(first.getByTestId("page-editor").locator('.page-document[data-local-human-caret="true"]')).toHaveCount(1);

    // Selecting a range in `other` highlights that span in `first` at ~22% opacity with 100% opaque foreground text.
    for (let i = 0; i < 6; i += 1) await other.keyboard.press("Shift+ArrowLeft");
    const remoteSel = first.locator('.ProseMirror-yjs-selection[data-collaborative-selection="true"]');
    await expect(remoteSel.first()).toBeVisible();
    const remoteSelStyle = await remoteSel.first().evaluate((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        bg: style.backgroundColor,
        opacity: style.opacity,
        clip: {
          x: Math.max(0, Math.floor(rect.left - 180)),
          y: Math.max(0, Math.floor(rect.top - 56)),
          width: Math.min(720, Math.ceil(rect.width + 360)),
          height: Math.ceil(rect.height + 96),
        },
      };
    });
    expect(remoteSelStyle.bg).toMatch(/(?:rgba\(\d+, \d+, \d+, 0\.22\)|\/\s*0\.2\d*\))/u);
    expect(remoteSelStyle.opacity).toBe("1");

    // Edits are kept as they are made: the header does not speak of saving.
    await expect(first.getByTestId("page-save-state")).toHaveText("");
    if (process.env.CURSOR_AUDIT_SCREENSHOT_DIR) {
      await first.screenshot({ path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/pages-unified-cursor-selection.png` });
      await first.screenshot({
        path: `${process.env.CURSOR_AUDIT_SCREENSHOT_DIR}/pages-unified-cursor-closeup.png`,
        clip: remoteSelStyle.clip,
      });
    }
    await first.screenshot({ path: test.info().outputPath("pages-coediting.png") });
  } finally {
    await second.close();
  }
});

/** Where `passage` starts, or ends, in the session's text, as the page keeps a position. */
function positionAt(server: Y.Doc, passage: string, end: boolean): unknown {
  const walk = (type: Y.XmlFragment | Y.XmlElement): Y.XmlText | null => {
    for (const child of type.toArray()) {
      if (child instanceof Y.XmlText && child.toString().includes(passage)) return child;
      if (child instanceof Y.XmlElement) { const found = walk(child); if (found) return found; }
    }
    return null;
  };
  const text = walk(server.getXmlFragment("prosemirror"))!;
  return Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(text, text.toString().indexOf(passage)
    + (end ? passage.length : 0)));
}

/**
 * Someone's presence on the page, as the session relays it; `caret` is the text their caret follows. A null state
 * is their client leaving the page.
 */
function awarenessFrom(server: Y.Doc, clientId: number, clock: number, state: Record<string, unknown> | null,
  caret?: string): Uint8Array {
  const at = caret ? positionAt(server, caret, true) : null;
  const update = encoding.createEncoder();
  encoding.writeVarUint(update, 1);
  encoding.writeVarUint(update, clientId);
  encoding.writeVarUint(update, clock);
  encoding.writeVarString(update, JSON.stringify(state && { ...state, ...(at ? { cursor: { anchor: at, head: at } } : {}) }));
  const message = encoding.createEncoder();
  encoding.writeVarUint(message, 1);
  encoding.writeVarUint8Array(message, encoding.toUint8Array(update));
  return encoding.toUint8Array(message);
}

/** The Agent's client on a long page, writing as its own client. */
const AGENT_CLIENT = 1_234_567;

/** A long page, Status at its top and Notes far below, open live; `stub` serves more before it opens. */
async function openLongPage(browser: Page, stub: (server: Y.Doc) => Promise<void> = async () => {}) {
  const filler = Array.from({ length: 60 }, (_, index) => `Background paragraph ${index + 1}.`).join("\n\n");
  const server = pageDocument(`# Relay\n\n## Status\n\nIn progress\n\n${filler}\n\n## Notes\n\nnone\n`);
  let send: (data: Uint8Array) => void = () => {};
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await stub(server);
  await servePageSession(browser, server, { connect: (next) => { send = next; } });
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  const editor = browser.getByTestId("page-editor");
  await expect(editor).toContainText("In progress");
  return { server, editor, push: (data: Uint8Array) => send(data) };
}

/** The Agent replaces `from` with `to` in the Notes, its caret after what it wrote. */
function agentWrites(server: Y.Doc, push: (data: Uint8Array) => void, clock: number, from: string, to: string,
  activity: string, caret = to) {
  const own = server.clientID;
  server.clientID = AGENT_CLIENT;
  editPageMarkdown(server, (markdown) => markdown.replace(from, to), "agent");
  server.clientID = own;
  push(awarenessFrom(server, AGENT_CLIENT, clock, { user: { name: "claude:2", color: "#7a5389", kind: "agent",
    conversationId: E2E_CHANNEL.id }, activity, block: "notes" }, caret));
}

/** Relay open live with grok:1 thinking in Status for 12s, writing from `conversationId`. */
async function openWithGrokThinking(browser: Page, conversationId: string) {
  await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
    pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-grok", name: "grok:1", status: "busy",
      conversationId, activity: "thinking", blockId: "status" }] }],
  });
  const server = pageDocument(BODY);
  let send: (data: Uint8Array) => void = () => {};
  await servePageSession(browser, server, { connect: (connected) => { send = connected; } });
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await openFirstPage(browser);
  await expect(browser.getByTestId("page-editor")).toContainText("In progress");
  const grok = { user: { name: "grok:1", color: "#7a5389", kind: "agent", conversationId }, block: "status" };
  const push = (data: Uint8Array) => send(data);
  push(awarenessFrom(server, AGENT_CLIENT, 1, { ...grok, activity: "thinking", since: Date.now() - 12_000 }, "In progress"));
  return { grok, push, server };
}

test("a co-writer's face says how long it has been thinking, and one that went quiet can be swapped for a faster one", async ({ page: browser }) => {
  await stubCoWriting(browser, "");
  await stubWriters(browser, ["grok", "claude"]);
  const { grok, push, server } = await openWithGrokThinking(browser, "channel-write");
  const pens = browser.getByTestId("page-pens");
  await expect(pens.getByRole("button", { name: /grok:1/u })).toHaveAttribute("title", /thinking 1[2-9]s/u);
  // Without room for its name beside it, the face says it briefly under it, no wider than itself.
  await expect(pens.locator(".page-pen-status")).toHaveText(/^1[2-9]s$/u);
  await browser.screenshot({ path: test.info().outputPath("co-writer-thinking.png") });

  // Its answer went quiet and was given up: the page says so, and offers the fastest other writer.
  push(awarenessFrom(server, AGENT_CLIENT, 2, { ...grok, activity: "watching", since: Date.now(), stalled: true }, "In progress"));
  await expect(pens.getByRole("button", { name: /grok:1/u })).toHaveAttribute("title", /went quiet/u);
  await pens.getByRole("button", { name: /grok:1/u }).click();
  const instead = browser.getByRole("button", { name: "Write with @claude instead" });
  await expect(pens.locator(".page-pen-status.is-stalled")).toBeVisible();
  await browser.screenshot({ path: test.info().outputPath("co-writer-quiet.png") });
  await instead.click();
  await expect.poll(async () => (await fixtureRequestBodies(browser, "write-message"))[0]?.body).toMatch(
    /^@claude You're co-writing page:p-relay with me live\./u);
});

test("an Agent at work stands in the margin beside its line, its channel under it, and opens it right there", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  // Named when the page was still called "Rely": beside the page the channel does not repeat the stale title.
  const write = { ...E2E_CHANNEL, id: "channel-write", name: "Co-writing Rely" };
  const wording = { ...E2E_CHANNEL, id: "channel-wording", name: "Wording" };
  await stubPages(browser, [page("p-relay", null, "Relay", "V")], [E2E_CHANNEL, write, wording]);
  const recent = new Date(Date.now() - 60_000).toISOString();
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [write, wording].map((channel) => ({ linkId: `l-${channel.id}`, conversationId: channel.id, pageId: "p-relay",
      blockId: channel === write ? "status" : "notes", source: "edit", createdAt: NOW, lastSeenAt: recent })),
    conversations: [
      { conversationId: write.id, name: write.name, activityAt: recent, headSequence: 1, readSequence: 1,
        lastMessage: { from: { kind: "user", label: "Yiming Hu" }, bodyPreview: "Say what changed for users.", sentAt: recent },
        agents: [{ instanceId: "i-grok", name: "grok:1", status: "busy" }] },
      { conversationId: wording.id, name: wording.name, activityAt: recent, headSequence: 1, readSequence: 1,
        lastMessage: { from: { kind: "user", label: "Yiming Hu" }, bodyPreview: "Is none too blunt?", sentAt: recent },
        agents: [] },
    ],
  });
  await fixtureJson(browser, "write-history", "**/api/xmatrix/channels/channel-write/history**", {
    messages: [{ messageId: "write-1", channelId: write.id, sequence: 1, body: "Say what changed for users.", sentAt: recent,
      reactions: [], annotations: [], attachments: [], from: E2E_USER_SENDER }],
    hasMore: false, historyHeadSequence: 1 });
  await openWithGrokThinking(browser, write.id);

  // The Agent is its pill in the margin, level with its line; its channel is the line under it, not a card of its own.
  const margin = browser.getByTestId("page-margin");
  const writer = margin.getByTestId("page-margin-writer");
  const pill = writer.getByRole("button", { name: "grok:1 is writing" });
  await expect(pill).toContainText(/Grok\s*thinking 1[2-9]s/u);
  const channel = writer.getByRole("button", { name: /^Open Co-writing/u });
  await expect(channel).toContainText("Co-writing · Yiming Hu: Say what changed for users.");
  await expect(channel).not.toContainText("Rely");
  const cards = margin.getByTestId("page-margin-card");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Wording");
  await expect(browser.getByTestId("page-pens")).toHaveCount(0);
  // The pill and the cards share their left edge; the comment icon stands under the face.
  const [pillBox, cardBox] = [(await pill.boundingBox())!, (await cards.boundingBox())!];
  expect(Math.abs(pillBox.x - cardBox.x), "the pill and the card start on one edge").toBeLessThan(1);
  const icon = (await channel.locator(".page-comment-icon").boundingBox())!;
  expect(Math.abs(icon.x + icon.width / 2 - (pillBox.x + 16)), "the icon is under the face").toBeLessThan(1.5);
  await browser.screenshot({ path: test.info().outputPath("writer-in-margin.png") });

  // Pressed, the pill stays where it is and its conversation opens right under it, on the same edge.
  await pill.click();
  const open = margin.getByTestId("page-margin-open");
  await expect(open).toBeVisible();
  await expect(pill).toHaveAttribute("aria-expanded", "true");
  const openBox = (await open.boundingBox())!;
  expect(Math.abs(openBox.x - pillBox.x), "the conversation starts on the pill's edge").toBeLessThan(1);
  expect(openBox.y, "the conversation is under the pill").toBeGreaterThan(pillBox.y + pillBox.height);
  await expect(channel).toHaveCount(0);
  // The card below makes room for it, as cards do for an open one.
  await expect.poll(async () => {
    const [opened, below] = [(await open.boundingBox())!, (await cards.boundingBox())!];
    return below.y - (opened.y + opened.height);
  }, { message: "the card below makes room for the open conversation" }).toBeGreaterThanOrEqual(4);
  await browser.screenshot({ path: test.info().outputPath("writer-open.png") });
  // Pressed again, it closes, and the line under the pill is back.
  await pill.click();
  await expect(open).toHaveCount(0);
  await expect(channel).toBeVisible();

  // On a phone there is no margin: the face stands at the edge, and its tag is no wider than the face.
  await browser.setViewportSize({ width: 393, height: 852 });
  const status = browser.getByTestId("page-pens").locator(".page-pen-status");
  await expect(status).toHaveText(/^1[2-9]s$/u);
  const face = browser.getByTestId("page-pens").getByRole("button", { name: /grok:1/u });
  await expect(face).toHaveAttribute("title", /thinking 1[2-9]s/u);
  const [tag, pen] = [(await status.boundingBox())!, (await face.boundingBox())!];
  expect(tag.x, "the tag reaches no further left than the face").toBeGreaterThanOrEqual(pen.x - 4);
  await browser.screenshot({ path: test.info().outputPath("writer-on-phone.png") });
});

// The open conversation stood under its Agent's pill, keyed by that pill; the Agent's live session ending (or it going
// idle) moved it, and it was mounted again: the reply being written lost its focus.
test("a conversation open under its Agent stays mounted, focus and all, as the Agent's session comes and goes", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const write = { ...E2E_CHANNEL, id: "channel-write", name: "Co-writing" };
  await stubPages(browser, [page("p-relay", null, "Relay", "V")], [E2E_CHANNEL, write]);
  const recent = new Date(Date.now() - 60_000).toISOString();
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
    links: [{ linkId: "l-write", conversationId: write.id, pageId: "p-relay", blockId: "status", source: "edit",
      createdAt: NOW, lastSeenAt: recent }],
    conversations: [{ conversationId: write.id, name: write.name, activityAt: recent, headSequence: 1, readSequence: 1,
      lastMessage: null, agents: [{ instanceId: "i-grok", name: "grok:1", status: "busy" }] }],
  });
  await fixtureJson(browser, "write-history", "**/api/xmatrix/channels/channel-write/history**", {
    messages: [{ messageId: "write-1", channelId: write.id, sequence: 1, body: "Say what changed.", sentAt: recent,
      reactions: [], annotations: [], attachments: [], from: E2E_USER_SENDER }],
    hasMore: false, historyHeadSequence: 1 });
  const { push, server } = await openWithGrokThinking(browser, write.id);

  const margin = browser.getByTestId("page-margin");
  await margin.getByTestId("page-margin-writer").getByRole("button", { name: "grok:1 is writing" }).click();
  const marginOpen = margin.getByTestId("page-margin-open");
  await marginOpen.getByTestId("document-tail-trigger").click();
  const reply = marginOpen.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]').first();
  await expect(reply).toBeVisible();
  await browser.keyboard.type("half a reply");
  await reply.evaluate((node) => { (node as HTMLElement & { kept?: boolean }).kept = true; });

  // Its live session ends; the page's own record of it carries on.
  push(awarenessFrom(server, AGENT_CLIENT, 2, null));
  await browser.waitForTimeout(400);
  await expect(marginOpen).toBeVisible();
  expect(await reply.evaluate((node) => ({ kept: (node as HTMLElement & { kept?: boolean }).kept === true,
    focused: document.activeElement === node }))).toEqual({ kept: true, focused: true });
  await browser.keyboard.type(" and the rest");
  await expectDraft(reply, "half a reply and the rest");
});

/** A long page whose conversation `link` names, with claude:2 at work for it and writing in the Notes far below. */
async function openLongPageWithClaudeWriting(browser: Page, link: (server: Y.Doc) => Record<string, unknown>) {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const recent = new Date(Date.now() - 60_000).toISOString();
  const opened = await openLongPage(browser, async (server) => {
    await stubClaudeWritingNotes(browser);
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
      links: [{ linkId: "l-claude", conversationId: E2E_CHANNEL.id, pageId: "p-relay", source: "edit", createdAt: NOW,
        lastSeenAt: recent, anchor: null, resolvedAt: null, ...link(server) }],
      conversations: [{ conversationId: E2E_CHANNEL.id, name: E2E_CHANNEL.name, activityAt: recent, headSequence: 0,
        readSequence: 0, lastMessage: null, agents: [{ instanceId: "i-claude", name: "claude:2", status: "busy", harness: "claude" }] }],
    });
  });
  agentWrites(opened.server, opened.push, 1, "none", "none yet, shipping Friday", "editing", "shipping Friday");
  const pill = browser.getByTestId("page-margin").getByRole("button", { name: /^claude:2 is writing/u });
  await expect(pill).toBeAttached();
  return { ...opened, pill, article: browser.locator(".app-page-article") };
}

test("an Agent's open channel brings the reader to it once, not again as its Agent comes and goes", async ({ page: browser }) => {
  const { server, push, pill, article } = await openLongPageWithClaudeWriting(browser, () => ({ blockId: "notes" }));
  // The reader opens the Agent's channel under its pill, far down the page, then scrolls back up to the Status.
  await pill.click();
  await expect(browser.getByTestId("page-margin").getByTestId("page-margin-open")).toBeVisible();
  await article.evaluate((element) => { element.scrollTop = 0; });
  // The Agent's live session leaves while its Run still works: its channel moves from under one pill to another.
  push(awarenessFrom(server, AGENT_CLIENT, 2, null));
  await expect(browser.locator(`.ProseMirror-yjs-cursor[data-client="${AGENT_CLIENT}"]`)).toHaveCount(0);
  // Nothing takes the reader back down: the page stays where they scrolled it.
  await browser.waitForTimeout(1_000);
  expect(await article.evaluate((element) => element.scrollTop)).toBe(0);
});

test("a discussion opens beside its passage, not under its Agent writing elsewhere on the page", async ({ page: browser }) => {
  const passage = "Background paragraph 3.";
  const { editor } = await openLongPageWithClaudeWriting(browser, (server) => ({ blockId: "status",
    anchor: { quote: passage, from: positionAt(server, passage, false), to: positionAt(server, passage, true) } }));
  // The reader opens the discussion near the top of the page; its Agent works far below.
  const margin = browser.getByTestId("page-margin");
  await margin.getByRole("button", { name: `Open ${E2E_CHANNEL.name} beside the page` }).click();
  const open = margin.getByTestId("page-margin-open");
  await expect(open).toBeInViewport();
  await expect(editor.getByText(passage, { exact: true })).toBeInViewport();
});

test("beside a long page, the margin tells what it holds out of view, and only that", async ({ page: browser }) => {
  const { server, push, pill, article } = await openLongPageWithClaudeWriting(browser, () => ({ blockId: "notes" }));
  // Someone only reading the Status is not work to scroll to; the margin does not tell of them.
  push(awarenessFrom(server, 7_654_321, 1, { user: { name: "Ada", color: "#4b6382", kind: "user" },
    activity: "viewing", block: "status" }, "In progress"));
  await article.evaluate((element) => { element.scrollTop = 0; });
  const margin = browser.getByTestId("page-margin");
  // The Agent writing the Notes far below, and its channel under it, are told at the margin's bottom edge.
  const below = browser.getByTestId("page-offscreen-below");
  await expect(below).toBeInViewport();
  await expect(below).toContainText("1 conversation below");
  await expect(below).toContainText("claude:2 working");
  await expect(browser.getByTestId("page-offscreen-above")).toHaveCount(0);
  // It stands in the margin, on the cards' edges.
  const [edge, column] = [(await below.boundingBox())!, (await margin.boundingBox())!];
  expect(Math.abs(edge.x - column.x), "on the margin's left edge").toBeLessThan(1);
  expect(Math.abs(edge.width - column.width), "as wide as a card").toBeLessThan(1);
  await browser.screenshot({ path: test.info().outputPath("margin-offscreen-below.png") });

  // Pressed, it brings the reader to the Agent, and nothing is out of view below then; Ada, reading above, is not told.
  await below.click();
  await expect(pill).toBeInViewport();
  await expect(below).toHaveCount(0);
  await expect(browser.getByTestId("page-offscreen-above")).toHaveCount(0);
});

// Protects navigation across a document: both directions, readable unread counts, position jumps and resolved filtering.
// The existing single-writer case covers presence, but cannot detect a missing direction or a misplaced conversation mark.
test("page conversation navigation shows both directions and jumps from its position rail", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1600, height: 900 });
  const reviews = [
    { id: "c-first", title: "First review", paragraph: 1, unread: 3 },
    { id: "c-middle", title: "Middle review", paragraph: 30, unread: 0 },
    { id: "c-later", title: "Later review", paragraph: 55, unread: 2 },
    { id: "c-last", title: "Last review", paragraph: 60, unread: 0 },
    { id: "c-resolved", title: "Finished review", paragraph: 5, unread: 0 },
  ];
  const recent = new Date(Date.now() - 60_000).toISOString();
  const { editor } = await openLongPage(browser, async (server) => {
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
      links: reviews.map((review) => {
        const quote = `Background paragraph ${review.paragraph}.`;
        return { linkId: `l-${review.id}`, conversationId: review.id, pageId: "p-relay", source: "discuss",
          blockId: "status", createdAt: NOW, lastSeenAt: review.id === "c-resolved" ? NOW : recent,
          resolvedAt: review.id === "c-resolved" ? NOW : null,
          anchor: { quote, from: positionAt(server, quote, false), to: positionAt(server, quote, true) } };
      }),
      conversations: reviews.map((review) => ({ conversationId: review.id, name: review.title,
        activityAt: review.id === "c-resolved" ? NOW : recent,
        headSequence: 1 + review.unread, readSequence: 1, lastMessage: null, agents: [] })),
    });
  });
  const article = browser.locator(".app-page-article");
  const middle = editor.getByText("Background paragraph 30.", { exact: true });
  await middle.scrollIntoViewIfNeeded();
  const above = browser.getByTestId("page-offscreen-above");
  const below = browser.getByTestId("page-offscreen-below");
  await expect(above).toContainText("1 conversation above");
  await expect(above).toContainText("3 unread");
  await expect(below).toContainText("2 conversations below");
  await expect(below).toContainText("2 unread");
  await expect(above).toBeInViewport();
  await expect(below).toBeInViewport();
  const edgeBox = (await below.boundingBox())!;
  const articleBox = (await article.boundingBox())!;
  expect(edgeBox.y + edgeBox.height, "the whole lower navigation stays inside the scrollport").toBeLessThanOrEqual(articleBox.y + articleBox.height);
  const style = await below.evaluate((node) => ({ height: node.getBoundingClientRect().height,
    shadow: getComputedStyle(node).boxShadow, background: getComputedStyle(node).backgroundColor }));
  expect(style).toEqual({ height: 32, shadow: "none", background: "rgba(0, 0, 0, 0)" });
  const rail = browser.getByRole("navigation", { name: "Page positions" });
  await expect(rail.getByRole("button")).toHaveCount(4);
  const viewport = browser.getByTestId("page-scroll-viewport");
  const start = await viewport.evaluate((node) => node.style.top);
  await browser.screenshot({ path: test.info().outputPath("conversation-navigation-desktop.png") });

  // The lower navigation goes to the nearest conversation, rather than the end of the document.
  await below.click();
  await expect(editor.getByText("Background paragraph 55.", { exact: true })).toBeInViewport();
  await expect.poll(() => viewport.evaluate((node) => node.style.top)).not.toBe(start);
  // Marks jump to their document anchor, even when the margin cards have been displaced.
  await rail.getByRole("button", { name: "First review · 3 unread", exact: true }).click();
  await expect(editor.getByText("Background paragraph 1.", { exact: true })).toBeInViewport();
  await expect.poll(() => article.evaluate((node) => node.scrollTop)).toBeLessThan(500);

  const all = browser.getByRole("button", { name: "All conversations, 5", exact: true });
  await all.click();
  const list = browser.getByTestId("page-conversations");
  await expect(list.getByRole("button", { name: /Finished review/u })).toBeVisible();
  await list.getByRole("button", { name: "Open", exact: true }).click();
  await expect(list.getByRole("button", { name: /Finished review/u })).toHaveCount(0);
  await expect(list.getByRole("button", { name: /First review/u })).toBeVisible();
  await list.getByRole("button", { name: "Resolved", exact: true }).click();
  await expect(list.getByRole("button", { name: /Finished review/u })).toBeVisible();
  await expect(list.getByRole("button", { name: /First review/u })).toHaveCount(0);
  await browser.getByRole("button", { name: "Done", exact: true }).click();
  await browser.setViewportSize({ width: 393, height: 852 });
  await expect(all).toBeInViewport();
  await all.click();
  await expect(list).toBeVisible();
  await browser.screenshot({ path: test.info().outputPath("conversation-navigation-phone.png") });
});

test("on a long page, who works out of view shows at its edges, and what an Agent writes is highlighted as its own", async ({ page: browser }) => {
  const { server, editor, push } = await openLongPage(browser, () => fixtureJson(browser, "page-agents",
    /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
      pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-claude", name: "claude:2", status: "busy",
        conversationId: E2E_CHANNEL.id, activity: "editing", blockId: "notes" }] }],
    }));

  // Someone edits the Status at the top; an Agent edits the Notes far below, writing as its own client.
  push(awarenessFrom(server, 7_654_321, 1, { user: { name: "Ada", color: "#4b6382", kind: "user" },
    activity: "editing", block: "status" }, "In progress"));
  agentWrites(server, push, 1, "none", "none yet, shipping Friday", "editing", "shipping Friday");

  // The Agent is its face at the right edge, as on a phone, waiting at the bottom and pointing down to its line.
  const below = browser.getByTestId("page-pens").getByRole("button", { name: "claude:2 is writing, below" });
  await expect(below).toBeVisible();
  await expect(browser.getByTestId("page-offscreen-below"), "an Agent is not named in the middle of the page").toHaveCount(0);
  await expect(browser.getByTestId("page-offscreen-above"), "Ada is in view").toHaveCount(0);
  // The Agent's new words are tinted in its colour, and the whole paragraph is highlighted as its own.
  const tinted = editor.locator(`.page-remote-change[data-client="${AGENT_CLIENT}"]`);
  await expect(tinted.first()).toBeAttached();
  await expect(tinted).toContainText(["shipping Friday"]);
  const inked = editor.locator(`.page-agent-ink[data-client="${AGENT_CLIENT}"]`);
  await expect.poll(async () => (await inked.allTextContents()).join("")).toBe("none yet, shipping Friday");
  // The Agent's ink already identifies its paragraph; no extra margin bar crowds the document.
  expect(await inked.first().evaluate((element) => getComputedStyle(element.closest("p")!, "::before").content)).toBe("none");
  await browser.screenshot({ path: test.info().outputPath("pages-people-below.png") });

  // Its face takes the reader to the Agent's line, beside which it now stands; the one now above is
  // named at the top edge.
  await below.click();
  await expect(editor.getByText("none yet, shipping Friday")).toBeInViewport();
  await expect(browser.getByTestId("page-pens").getByRole("button", { name: "claude:2 is writing", exact: true }))
    .toBeVisible();
  await browser.screenshot({ path: test.info().outputPath("pages-agent-pen-beside.png") });
  await expect(browser.getByTestId("page-offscreen-above")).toHaveText(/Ada · Editing/u);
  // It stands on the right, with the other marks of people at work, never centred over the text.
  const chip = (await browser.getByTestId("page-offscreen-above").boundingBox())!;
  const viewport = browser.viewportSize()!;
  expect(chip.x, "the chip is on the right").toBeGreaterThan(viewport.width / 2);
  await browser.screenshot({ path: test.info().outputPath("pages-people-above.png") });
  await browser.getByTestId("page-offscreen-above").click();
  await expect(editor.getByText("In progress")).toBeInViewport();

  // The words' tint fades once they are a few seconds old; the paragraph stays highlighted for longer.
  await expect(tinted).toHaveCount(0, { timeout: 10_000 });
  await expect.poll(async () => (await inked.allTextContents()).join("")).toBe("none yet, shipping Friday");

  // Its caret rests where its edit ended while its Run lives; at rest its name is at the edge, not in the text.
  const caret = editor.locator(`.ProseMirror-yjs-cursor[data-client="${AGENT_CLIENT}"]`);
  await expect(caret).toHaveCount(1);
  await expect(caret.locator("div")).toBeHidden();
  const committed = (headRevision: number) => {
    const notice = encoding.createEncoder();
    encoding.writeVarUint(notice, 2);
    encoding.writeVarString(notice, JSON.stringify({ type: "committed", revision: headRevision, headRevision }));
    return encoding.toUint8Array(notice);
  };
  // Its Run finishes the turn: the caret stays, dimmed.
  await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
    pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-claude", name: "claude:2", status: "idle",
      conversationId: E2E_CHANNEL.id, activity: "editing", blockId: "notes" }] }],
  });
  push(committed(5));
  await expect(caret).toHaveClass(/is-idle/u);
  await browser.screenshot({ path: test.info().outputPath("pages-agent-caret-idle.png") });
  // The Run goes to sleep: its caret goes with it.
  await fixtureJson(browser, "page-agents", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, { pages: [] });
  push(committed(6));
  await expect(caret).toHaveCount(0);
});

test("an Agent writing above what the reader sees waits under the page's controls, clear of the window's search", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1100, height: 760 });
  const { server, editor, push } = await openLongPage(browser, () => fixtureJson(browser, "page-agents",
    /\/api\/xmatrix\/spaces\/[^/]+\/page-links\/agents$/u, {
      pages: [{ pageId: "p-relay", agents: [{ instanceId: "i-claude", name: "claude:2", status: "busy",
        conversationId: E2E_CHANNEL.id, activity: "editing", blockId: "status" }] }],
    }));
  const own = server.clientID;
  server.clientID = AGENT_CLIENT;
  editPageMarkdown(server, (markdown) => markdown.replace("In progress", "In progress, moving the relay"), "agent");
  server.clientID = own;
  push(awarenessFrom(server, AGENT_CLIENT, 1, { user: { name: "claude:2", color: "#7a5389", kind: "agent",
    conversationId: E2E_CHANNEL.id }, activity: "editing", block: "status" }, "moving the relay"));
  await expect(editor).toContainText("moving the relay");
  const controls = browser.getByTestId("page-controls");
  const band = (await controls.boundingBox())!;

  // The reader scrolls past the Agent's line: the page moves under the band, the controls do not.
  await browser.locator(".app-page-article").evaluate((article) => { article.scrollTop = 600; });
  const above = browser.getByTestId("page-pens").getByRole("button", { name: "claude:2 is writing, above" });
  await expect(above).toBeVisible();
  expect(await controls.boundingBox()).toEqual(band);
  // Its face waits at the top of the page, below the band and the window's search in it.
  const face = (await above.boundingBox())!;
  const search = (await browser.locator(".app-global-bar").getByRole("button", { name: "Search" }).boundingBox())!;
  expect(face.y).toBeGreaterThanOrEqual(band.y + band.height);
  expect(face.y).toBeGreaterThanOrEqual(search.y + search.height);
  await browser.screenshot({ path: test.info().outputPath("pages-pen-above-band.png") });
});

test("typing fast at the top of a busy page while an Agent writes keeps every key and the Agent's words", async ({ page: browser }) => {
  // React #185 in production: on a slow device, every key and the page state derived from it (outline,
  // presence, anchor offsets) queued commit after commit until React gave up, and the editor then fell
  // behind the session and wrote its stale document back over what an Agent had written.
  const errors: string[] = [];
  browser.on("pageerror", (error) => errors.push(error.message));
  const { server, editor, push } = await openLongPage(browser);
  agentWrites(server, push, 1, "none", "none yet", "writing");

  // A slow device: the page renders slower than the keys arrive.
  await browser.screenshot({ path: "/tmp/claude-1000/ime-0.png", clip: { x: 384, y: 60, width: 500, height: 140 } });
  const cdp = await browser.context().newCDPSession(browser);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  // An empty paragraph opens the page, and the title is typed into its heading, key after key.
  await editor.locator("h1").click({ position: { x: 5, y: 8 } });
  await browser.keyboard.press("Home");
  await browser.keyboard.press("Enter");
  const typed = "Please keep the relay notes current while the migration runs this week ";
  const typing = browser.keyboard.type(typed);
  for (let step = 2; step <= 6; step += 1) {
    await browser.waitForTimeout(150);
    agentWrites(server, push, step, step === 2 ? "none yet" : `none yet ${step - 1}`, `none yet ${step}`, "writing");
  }
  await typing;
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

  await expect(editor.locator("h1")).toContainText(typed.trim());
  await expect.poll(() => pageMarkdown(server)).toContain(typed.trim());
  expect(errors, "no update loop while typing").toEqual([]);
  // Later input leaves the Agent's words as the session has them.
  await browser.waitForTimeout(1_000);
  await browser.keyboard.type("!");
  await expect.poll(() => pageMarkdown(server)).toContain(`${typed}!`);
  expect(pageMarkdown(server)).toContain("none yet 6");
  await expect(editor).toContainText("none yet 6");
});

for (const width of [1280, 393]) test.describe(`page links at ${width}px`, () => {
  test.use({ viewport: { width, height: 852 }, isMobile: width === 393, hasTouch: width === 393 });

  // The formatting case below only checks the anchor exists. It cannot catch an editor swallowing its click.
  test("plain URLs and Markdown links open directly while the page is editable", async ({ page: browser }) => {
    await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
    await browser.context().route("https://example.com/**", (route) => route.fulfill({ body: "Linked page" }));
    const document = pageDocument("# Relay\n\nhttps://example.com/plain\n\n[Markdown guide](https://example.com/markdown)\n\n" +
      "[**Formatted guide**](https://example.com/formatted)\n\nKeep editing here.\n");
    const editor = width === 393 ? await openRelayOnPhone(browser, document) : await openLivePage(browser, document);
    await expect(editor.locator(".page-document")).toHaveAttribute("contenteditable", "true");
    for (const path of ["plain", "markdown", "formatted"]) {
      const link = editor.locator(`a[href="https://example.com/${path}"]`);
      const opened = browser.waitForEvent("popup", { timeout: 5_000 });
      if (width === 393) await link.tap();
      else await link.click();
      const destination = await opened;
      await expect(destination).toHaveURL(`https://example.com/${path}`);
      await destination.close();
    }
    await expect(browser).toHaveURL(/\/pages\?page=p-relay/u);
    await editor.getByText("Keep editing here.").click();
    await browser.keyboard.press("End");
    await browser.keyboard.type(" Still editable.");
    await expect(editor).toContainText("Keep editing here. Still editable.");
  });
});

test("link text can still be selected and its address edited, and unsafe links never open", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const editor = await openLivePage(browser,
    "# Relay\n\n[A guide to the rollout](https://example.com/guide)\n\n" +
    "[Unsafe script](javascript:alert%281%29)\n\n[Unsafe data](data:text/html,blocked)\n\nKeep editing here.\n");
  const opened: Page[] = [];
  browser.on("popup", (popup) => opened.push(popup));
  const guide = editor.getByRole("link", { name: "A guide to the rollout" });
  const bounds = (await guide.boundingBox())!;
  await browser.mouse.move(bounds.x + 3, bounds.y + bounds.height / 2);
  await browser.mouse.down();
  await browser.mouse.move(bounds.x + bounds.width - 3, bounds.y + bounds.height / 2, { steps: 8 });
  await browser.mouse.up();
  await expect(browser.getByTestId("page-selection-menu")).toBeVisible();
  expect(opened).toHaveLength(0);

  // The caret stays in the selected guide. Move within that text, rather than
  // counting visual rows from a decorated heading.
  await expect(editor.locator(".page-document")).toBeFocused();
  await browser.keyboard.press("ArrowLeft");
  await editor.locator('[data-edit-link="https://example.com/guide"]').click();
  await expect(browser.getByRole("textbox", { name: "Link address" })).toHaveValue("https://example.com/guide");
  await browser.keyboard.press("Escape");
  for (const name of ["Unsafe script", "Unsafe data"]) await editor.getByRole("link", { name }).click();
  await editor.getByText("Keep editing here.").click();
  await browser.keyboard.press("End");
  await browser.keyboard.type(" Safe.");
  await expect(editor).toContainText("Keep editing here. Safe.");
  expect(opened).toHaveLength(0);
});

test("everyday editing works as in Google Docs: rename the page, grow a table, links from typed URLs", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1280, height: 800 });
  // A page is named by its document's first top-level heading; one without such a heading reads "Untitled"
  // above its text, and clicking it starts that heading in the document.
  await stubPages(browser, [page("p-relay", null, "Untitled", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const server = pageDocument("## Relay\n\n| Area | State |\n|---|---|\n| Search | Shipped |\n\nSee the notes.\n");
  const editor = await openLivePage(browser, server);

  // Click, type. It is the document's own h1, drawn as any page's name.
  const title = editor.getByTestId("page-title");
  await expect(title).toHaveText("Untitled");
  await title.click();
  await browser.keyboard.type("Relay service");
  await expect(editor.locator("h1").first()).toHaveText(/^(# )?Relay service$/u);
  await expect.poll(() => pageMarkdown(server)).toMatch(/^# Relay service\n\n## Relay\n/u);
  await expect(editor.getByTestId("page-title")).toHaveCount(0);

  // In a table, its controls grow rows and columns. The rest of the page has no formatting toolbar.
  await expect(browser.getByTestId("page-toolbar")).toHaveCount(0);
  await editor.locator("td", { hasText: "Shipped" }).click();
  const toolbar = browser.getByTestId("page-table-tools");
  await toolbar.getByRole("button", { name: "Add a row below" }).click();
  await expect(editor.locator("tr")).toHaveCount(3);
  await toolbar.getByRole("button", { name: "Add a column to the right" }).click();
  await expect(editor.locator("tr").first().locator("th")).toHaveCount(3);

  // A typed URL becomes a link.
  await editor.getByText("See the notes.").click();
  await browser.keyboard.press("End");
  await browser.keyboard.type(" https://xmatrix.sh/docs ");
  await expect(editor.locator('a[href="https://xmatrix.sh/docs"]')).toBeVisible();
  await expect.poll(() => pageMarkdown(server)).toContain("See the notes. <https://xmatrix.sh/docs>\n");
  await expect.poll(() => pageMarkdown(server)).toMatch(/\| Search \| Shipped \| +\|\n\| +\| +\| +\|/u);
});

const PROMPT_FILE = {
  repository: "LambdaLabsHQ/xmatrix", path: "docs/prompts/bootstrap.md", ref: null, sha: "abc1234def5678", size: 210,
  htmlUrl: "https://github.com/LambdaLabsHQ/xmatrix/blob/main/docs/prompts/bootstrap.md",
  text: "# Startup prompt\n\nYou are running inside an xMatrix session.\n\n- Follow the [channel contract](contract.md).\n" +
    "- Keep responses concise.\n\n```sh\nxmatrix send <channel-id> \"<message>\"\n```\n",
  truncated: false,
};

test("a GitHub file the page embeds is drawn below its link, read through the Hub", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-github-file", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/github-file\?href=/u,
    PROMPT_FILE);
  const editor = await openLivePage(browser,
    "# Relay\n\n## Startup prompt\n\n[bootstrap.md](xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md)\n");
  const card = editor.getByTestId("page-github-file");
  await expect(card).toContainText("LambdaLabsHQ/xmatrix / docs/prompts/bootstrap.md");
  await expect(card).toContainText("default branch · abc1234");
  await expect(card.locator("h1", { hasText: "Startup prompt" })).toBeVisible();
  await expect(card.locator("pre")).toContainText("xmatrix send <channel-id>");
  await expect(card.getByRole("link", { name: "channel contract" }), "links point where they do on GitHub")
    .toHaveAttribute("href", "https://github.com/LambdaLabsHQ/xmatrix/blob/main/docs/prompts/contract.md");
  await expect(card.getByRole("link", { name: "Open on GitHub" })).toHaveAttribute("href", PROMPT_FILE.htmlUrl);
  await browser.screenshot({ path: test.info().outputPath("pages-github-file.png") });
  await browser.setViewportSize({ width: 393, height: 852 });
  await expect(card.getByRole("link", { name: "Open on GitHub" })).toBeVisible();
  await expect.poll(() => card.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await browser.screenshot({ path: test.info().outputPath("pages-github-file-mobile.png") });
});

test("a long embedded file unfolds while its source stays accessible", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-github-file", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/github-file\?href=/u,
    { ...PROMPT_FILE, text: "# Startup prompt\n\n" + "A paragraph in the prompt.\n\n".repeat(40) + "The end of the prompt.\n" });
  const editor = await openLivePage(browser,
    "[bootstrap.md](xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md)\n");
  const file = editor.getByTestId("page-github-file");
  await expect(file.getByRole("button", { name: "Show all" })).toBeVisible();
  await expect(file.getByRole("link", { name: "Open on GitHub" })).toBeVisible();
  await file.getByRole("button", { name: "Show all" }).click();
  await expect(file.getByText("The end of the prompt.", { exact: true })).toBeVisible();
  await expect(file.getByRole("button", { name: "Show all" })).toHaveCount(0);
});

test("the insert menu embeds a pasted GitHub file link, and a refusal names what is missing", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-github-file", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay\/github-file\?href=/u,
    { error: "Connect GitHub for this Space to show embedded files", code: "github_connection_required" }, { status: 409 });
  const server = pageDocument("# Relay\n\n## Prompts\n\nThe startup prompt:\n");
  const editor = await openLivePage(browser, server);
  await editor.getByText("The startup prompt:", { exact: true }).click();
  await browser.keyboard.press("End");
  await browser.keyboard.press("Enter");
  await browser.keyboard.type("/github");
  await expect(browser.getByTestId("page-insert-menu")).toContainText("GitHub file");
  await browser.keyboard.press("Enter");
  const form = browser.getByTestId("page-embed-github-file");
  await form.getByRole("textbox", { name: "GitHub file link" }).fill("https://github.com/LambdaLabsHQ/xmatrix/tree/main/docs");
  await form.getByRole("button", { name: "Embed" }).click();
  await expect(form, "a folder link is not a file").toContainText("Paste a file link");
  await form.getByRole("textbox", { name: "GitHub file link" })
    .fill("https://github.com/LambdaLabsHQ/xmatrix/blob/main/docs/prompts/bootstrap.md");
  await browser.screenshot({ path: test.info().outputPath("pages-github-file-insert.png") });
  await form.getByRole("button", { name: "Embed" }).click();
  await expect(form).toBeHidden();
  await expect.poll(() => pageMarkdown(server))
    .toContain("[bootstrap.md](xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md?ref=main)");
  await expect(editor.getByTestId("page-github-file")).toContainText("Connect GitHub for this Space to show this file.");
  await browser.screenshot({ path: test.info().outputPath("pages-github-file-refused.png") });
});


test("page deletion requires confirmation, reports refusal, and can retry", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-delete", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay$/u,
    { error: "Move or remove its child pages first" }, { method: "DELETE", status: 409 });
  await openLivePage(browser);
  await browser.getByRole("button", { name: "Delete page", exact: true }).click();
  const dialog = browser.getByRole("dialog", { name: "Delete this page?" });
  await expect(dialog).toContainText("version history");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(await fixtureRequestRecords(browser, "page-delete")).toHaveLength(0);
  await browser.getByRole("button", { name: "Delete page", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete page" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await fixtureJson(browser, "page-delete", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-relay$/u,
    { removed: true }, { method: "DELETE" });
  await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [] });
  await dialog.getByRole("button", { name: "Delete page" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(browser).not.toHaveURL(/page=p-relay/u);
  await expect(browser.getByTestId("page-editor")).toHaveCount(0);
});

test("a page with children cannot be deleted from the confirmation", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V"), page("p-child", "p-relay", "Child", "V")]);
  await openLivePage(browser);
  await browser.getByRole("button", { name: "Delete page", exact: true }).click();
  const dialog = browser.getByRole("dialog", { name: "Delete this page?" });
  await expect(dialog).toContainText("child pages first");
  await expect(dialog.getByRole("button", { name: "Delete page" })).toBeDisabled();
});


test("on a keyboard, Tab takes the suggested change in front of the reader and Escape leaves it, as in Cursor", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1280, height: 860 });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await stubSuggestion(browser);
  const editor = await openLivePage(browser, SUGGEST_LIVE);
  const mark = browser.getByRole("toolbar", { name: /^claude:2 suggests this change/u });
  await expect(mark).toHaveAccessibleName(/1 of 4$/u);
  await expect(mark.getByRole("button", { name: "Take this change" })).toHaveAttribute("title", "Accept (Tab)");
  await editor.locator("h2", { hasText: "Plan" }).click();
  await browser.keyboard.press("Tab");
  await expect(mark).toHaveAccessibleName(/1 of 3$/u);
  await expect(editor).toContainText("Shipped this week.");
  await browser.keyboard.press("Escape");
  await browser.keyboard.press("Tab");
  await browser.keyboard.press("Tab");
  await expect(mark).toBeHidden();
  await expect(editor).not.toContainText("drain the queue");
  await expect(editor).toContainText("DNS is ready.");
  await expect.poll(async () => fixtureRequestBodies(browser, "suggestion-review")).toEqual([{ through: 5 }]);
});

test("a discussion near the page's end opens at its passage without lengthening the page, its thread scrolling", async ({ page: browser }) => {
  const passage = "Background paragraph 52.";
  const { editor, article } = await openLongPageWithClaudeWriting(browser, (server) => ({ blockId: "status",
    anchor: { quote: passage, from: positionAt(server, passage, false), to: positionAt(server, passage, true) } }));
  const margin = browser.getByTestId("page-margin");
  const length = () => article.evaluate((element) => element.scrollHeight);
  await editor.getByText(passage, { exact: true }).scrollIntoViewIfNeeded();
  const before = await length();
  await margin.getByRole("button", { name: `Open ${E2E_CHANNEL.name} beside the page` }).click();
  const open = margin.getByTestId("page-margin-open");
  await expect(open).toBeInViewport();
  // It stays level with its passage, no taller than the room left, its messages scrolling inside; the Agent's pill after
  // it fits before the text's end or waits until it closes. The page is as long as before, with no blank stretch below.
  await expect.poll(async () => Math.abs((await open.boundingBox())!.y
    - (await editor.getByText(passage, { exact: true }).boundingBox())!.y)).toBeLessThan(24);
  await expect.poll(async () => {
    const [column, text] = [(await margin.boundingBox())!, (await editor.locator(".page-document").boundingBox())!];
    return column.y + column.height - (text.y + text.height);
  }).toBeLessThanOrEqual(1);
  expect((await open.boundingBox())!.height).toBeLessThan(34 * 16);
  expect(await length()).toBeLessThanOrEqual(before + 1);
  await browser.screenshot({ path: test.info().outputPath("margin-open-at-end.png") });
  // Closed, the pill is back beside its line.
  await open.getByRole("button", { name: "Close the conversation" }).click();
  await expect(browser.getByTestId("page-margin").getByRole("button", { name: /^claude:2 is writing/u })).toBeVisible();
  expect(await length()).toBeLessThanOrEqual(before + 1);
});

test("a discussion with many conversations above it opens level with its passage, not down the page", async ({ page: browser }) => {
  const passage = "Background paragraph 6.";
  const recent = new Date(Date.now() - 60_000).toISOString();
  const others = Array.from({ length: 8 }, (_, index) => `c-above-${index}`);
  await browser.setViewportSize({ width: 1600, height: 900 });
  const { editor } = await openLongPage(browser, async (server) => {
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
      links: [
        ...others.map((conversationId) => ({ linkId: `l-${conversationId}`, conversationId, pageId: "p-relay",
          source: "edit", createdAt: NOW, lastSeenAt: recent, anchor: null, resolvedAt: null, blockId: "status" })),
        { linkId: "l-passage", conversationId: E2E_CHANNEL.id, pageId: "p-relay", source: "discuss", createdAt: NOW,
          lastSeenAt: recent, resolvedAt: null, blockId: "status",
          anchor: { quote: passage, from: positionAt(server, passage, false), to: positionAt(server, passage, true) } },
      ],
      conversations: [...others, E2E_CHANNEL.id].map((conversationId) => ({ conversationId,
        name: conversationId === E2E_CHANNEL.id ? E2E_CHANNEL.name : `Above ${conversationId}`, activityAt: recent,
        headSequence: 1, readSequence: 1, agents: [],
        lastMessage: { from: { kind: "user", label: "Yiming Hu" }, bodyPreview: "A note about the status.", sentAt: recent } })),
    });
  });
  const article = browser.locator(".app-page-article");
  const margin = browser.getByTestId("page-margin");
  const text = editor.getByText(passage, { exact: true });
  const button = margin.getByRole("button", { name: `Open ${E2E_CHANNEL.name} beside the page` });
  await expect(button).toBeVisible();
  // Reach the closed card before measuring what opening it does. It can sit
  // below the viewport while the cards above it are still being measured;
  // Playwright's click would otherwise include its own scroll in this delta.
  await button.scrollIntoViewIfNeeded();
  const scrolled = await article.evaluate((element) => element.scrollTop);
  await button.click();
  const open = margin.getByTestId("page-margin-open");
  await expect(open).toBeVisible();
  // The cards that have no room above it wait; the open one does not take the column, and the reader, down the page.
  await expect.poll(async () => Math.abs((await open.boundingBox())!.y - (await text.boundingBox())!.y)).toBeLessThan(24);
  // At most it is brought into view where it sits: the passage stays on screen beside it.
  await browser.waitForTimeout(500);
  expect(await article.evaluate((element) => element.scrollTop) - scrolled).toBeLessThan(300);
  await expect(text).toBeInViewport();
  await expect(open.getByRole("button", { name: "Close the conversation" })).toBeInViewport();
});

test("a comment written beside an open discussion never lies over it: the thread ends above the box or stands under it", async ({ page: browser }) => {
  const passage = "Background paragraph 6.";
  const recent = new Date(Date.now() - 60_000).toISOString();
  await browser.setViewportSize({ width: 1600, height: 900 });
  const { editor } = await openLongPage(browser, async (server) => {
    await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, {
      links: [{ linkId: "l-passage", conversationId: E2E_CHANNEL.id, pageId: "p-relay", source: "discuss", createdAt: NOW,
        lastSeenAt: recent, resolvedAt: null, blockId: "status",
        anchor: { quote: passage, from: positionAt(server, passage, false), to: positionAt(server, passage, true) } }],
      conversations: [{ conversationId: E2E_CHANNEL.id, name: E2E_CHANNEL.name, activityAt: recent,
        headSequence: 1, readSequence: 1, agents: [],
        lastMessage: { from: { kind: "user", label: "Yiming Hu" }, bodyPreview: "A note about the status.", sentAt: recent } }],
    });
  });
  const margin = browser.getByTestId("page-margin");
  await margin.getByRole("button", { name: `Open ${E2E_CHANNEL.name} beside the page` }).click();
  const open = margin.getByTestId("page-margin-open");
  await expect(open).toBeVisible();
  const box = browser.getByTestId("page-comment-box");
  const apart = async () => {
    const [thread, comment] = [(await open.boundingBox())!, (await box.boundingBox())!];
    return thread.y + thread.height <= comment.y || comment.y + comment.height <= thread.y;
  };
  // Just under the thread's passage there is no room for the thread above the box: it stands under it. Further
  // down, it keeps its place and ends over the box. Either way both are whole, and the box is beside its passage.
  for (const commented of ["Background paragraph 7.", "Background paragraph 14."]) {
    await commentOn(browser, commented);
    await expect(box).toBeVisible();
    await expect(open).toBeVisible();
    await expect.poll(apart).toBe(true);
    expect(Math.abs((await box.boundingBox())!.y - (await editor.getByText(commented, { exact: true }).boundingBox())!.y))
      .toBeLessThan(24);
    await browser.screenshot({ path: test.info().outputPath(`comment-beside-open-${commented.replace(/\D/gu, "")}.png`) });
    await browser.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
  }
  // Closed, the thread is back level with its passage.
  await expect.poll(async () => Math.abs((await open.boundingBox())!.y
    - (await editor.getByText(passage, { exact: true }).boundingBox())!.y)).toBeLessThan(24);
});

test("a page's code blocks take syntax inks by their fence's language, and a table in a fence stays plain", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const server = pageDocument("# Relay\n\n```ts\nconst ready = true;\n```\n\n```\ngroup  product id\nPro    sh.xmatrix.app.pro.annual\n```\n");
  new awarenessProtocol.Awareness(server).setLocalState(null);
  await servePageSession(browser, server);
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  await browser.getByTestId("page-tree").getByRole("button", { name: "Relay" }).click();
  const blocks = browser.locator(".ProseMirror.page-document[contenteditable] pre");
  await expect(blocks.first().locator(".hljs-keyword")).toHaveText("const");
  await expect(blocks.nth(1)).toContainText("sh.xmatrix.app.pro.annual");
  await expect(blocks.nth(1).locator("[class*='hljs-']")).toHaveCount(0);
});

test("a title typed through an IME hides \"Untitled\" while the text is composed, before the editor reads any in", async ({ page: browser }) => {
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [] });
  await fixtureJson(browser, "migration-read", /\/api\/xmatrix\/spaces\/[^/]+\/page-migration$/u,
    { spaceId: E2E_SPACE.id, state: "none", version: 0, drafter: null, draft: { pages: [] }, sources: [], report: null });
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
  await browser.getByRole("button", { name: "Create the first page" }).click();
  const title = browser.getByTestId("page-title");
  const editor = browser.getByTestId("page-editor").locator(".page-document");
  await expect(editor).toBeFocused();
  const placeholder = () => title.evaluate((node) => getComputedStyle(node, "::before").content);
  await expect.poll(placeholder).toBe('"Untitled"');
  // The IME draws its marked text in the line itself; "Untitled" would stand under it.
  await editor.evaluate((dom) => dom.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })));
  await expect.poll(placeholder).toMatch(/^(none|normal)$/u);
  // A composition given up leaves the line empty, and named "Untitled" again.
  await editor.evaluate((dom) => dom.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "" })));
  await expect.poll(placeholder).toBe('"Untitled"');
});

test("typing @agent with launch conditions in a Page completes Space repos, machines, and models via the ported composer completion", async ({ page: browser }) => {
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  await fixtureJson(browser, "page-regs", /\/api\/xmatrix\/spaces\/[^/]+\/agent-registrations(?:\?.*)?$/u, {
    registrations: [{
      key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness: "codex" },
      displayName: "codex",
      machineName: "My Mac",
      models: ["gpt-5-codex"],
      modelCatalog: [{ model: "gpt-5-codex", efforts: [{ value: "high" }] }],
    }],
  });
  await fixtureJson(browser, "page-launch-targets", /\/api\/xmatrix\/spaces\/[^/]+\/launch-targets(?:\?.*)?$/u, {
    spaceId: E2E_SPACE.id,
    repoStatus: "authorized",
    repos: [{ value: "owner/xmatrix" }],
    workspaces: [],
  });
  const editor = await openLivePage(browser);
  await editor.getByText("In progress").click();
  await browser.keyboard.press("End");
  await browser.keyboard.type(" @codex rep");
  const completion = browser.getByTestId("page-composer-completion");
  await expect(completion).toBeVisible();
  await expect(completion.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await browser.keyboard.press("Tab");
  await expect(editor).toContainText("@codex repo:owner/xmatrix");
});

test("page reading column expands proportionally on wide or zoomed-out viewports instead of freezing at 48rem", async ({ page: browser }) => {
  await browser.setViewportSize({ width: 1440, height: 860 });
  await stubPages(browser, [page("p-relay", null, "Relay", "V")]);
  await fixtureJson(browser, "page-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?.*$/u, { links: [] });
  const editor = await openLivePage(browser);
  const article = browser.locator(".app-page-article");
  const at1440 = (await editor.boundingBox())!;
  expect(at1440.width).toBeGreaterThanOrEqual(640);

  await browser.setViewportSize({ width: 2240, height: 1100 });
  await expect.poll(async () => (await editor.boundingBox())?.width ?? 0).toBeGreaterThan(1100);
  const [articleBox, editorBox] = await Promise.all([article.boundingBox(), editor.boundingBox()]);
  expect(editorBox!.width).toBeGreaterThan(at1440.width + 300);
  expect(editorBox!.x - articleBox!.x).toBeGreaterThan(48);
});
