import type { Page } from "@playwright/test";
import * as encoding from "lib0/encoding";
import * as syncProtocol from "y-protocols/sync";

import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { pageDocument, startedMarkdown } from "./page-document-fixture";
import { paintedMainTop } from "./painted-timeline-frames";

import { E2E_CHANNEL, E2E_MOBILE_CONTEXT, E2E_SPACE, installWorkspaceStubs } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule, releaseFixture } from "./in-page-api-fixtures";

test.use(E2E_MOBILE_CONTEXT);

const NOW = "2026-09-27T12:00:00.000Z";
const summary = (pageId: string, parentPageId: string | null, title: string) => ({ pageId, parentPageId, title,
  position: "V", accessMode: "open", headRevision: 3, agentSuggestOnly: false, canEdit: true, updatedAt: NOW,
  publishedAt: null });
const PAGE_TREE_PATTERN = /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u;

async function installPageMediaUploadFixtures(page: Page, created: ReturnType<typeof summary>) {
  await fixtureJson(page, `${created.pageId}-tree`, PAGE_TREE_PATTERN,
    { pages: [summary("p-lambda", null, "Lambda Labs"), created] }, { method: "GET" });
  await fixtureRule(page, { id: "page-media-intent", pattern: "**/relay-v2/private-r2/upload-intents", method: "POST",
    responder: { kind: "relayV2UploadIntent" } });
  await fixtureJson(page, "page-media-bytes", "**/relay-v2/private-r2/uploads/**", { verified: true }, { method: "PUT" });
  await fixtureJson(page, "page-media-ref", "**/relay-v2/private-r2/blob-refs", { version: 1 }, { method: "POST" });
}

// A first paste makes the Page asynchronously. Media must use that permanent
// identity rather than capture the empty Page's null id before creation ends.
test("a first image paste waits for its new Page before binding media", async ({ page }) => {
  await installMobilePages(page, [summary("p-lambda", null, "Lambda Labs")]);
  const created = summary("p-image", null, "Untitled");
  await fixtureRule(page, { id: "image-page-create", pattern: PAGE_TREE_PATTERN, method: "POST",
    responder: { kind: "deferred", json: { page: created, seeded: true } } });
  await installPageMediaUploadFixtures(page, created);
  await openMobilePages(page);
  await page.locator(".app-mobile-create-fab").tap();
  const editor = page.getByTestId("page-editor").locator(".page-document");
  await expect(editor).toBeFocused();
  await editor.evaluate(element => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=="),
      ch => ch.charCodeAt(0))], "first.png", { type: "image/png" }));
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect.poll(async () => (await fixtureRequestBodies(page, "image-page-create")).length).toBe(1);
  await releaseFixture(page, "image-page-create");
  await expect.poll(async () => (await fixtureRequestBodies(page, "page-media-ref")).length).toBe(1);
  const [bound] = await fixtureRequestBodies(page, "page-media-ref");
  expect(bound).toMatchObject({ ownerKind: "page_media", ownerId: "p-image", visibilityScopeId: `space:${E2E_SPACE.id}` });
  expect(bound!.refId).toMatch(/^page-media:p-image:[0-9a-f]{64}$/u);
  await expect(page.getByTestId("page-media")).toHaveCount(1);
  await expect(page.getByTestId("page-media-failure")).toHaveCount(0);
});

/** The Pages stubs every phone case here shares: a workspace with a page tree. */
async function installMobilePages(page: Page, pages: Array<ReturnType<typeof summary>>, space = E2E_SPACE) {
  await installWorkspaceStubs(page, { spaces: [space], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "page-tree", PAGE_TREE_PATTERN, { pages });
}

/** Opens the workspace on a phone and the Pages dock tab, landing on the list. */
async function openMobilePages(page: Page) {
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  const dock = page.getByRole("navigation", { name: "Primary" });
  await dock.getByRole("button", { name: "Memory" }).tap();
  const list = page.getByTestId("page-list");
  await expect(list).toContainText("Lambda Labs");
  return { dock, list };
}

// On a phone Pages works like Channels: a list, and a page is a pushed screen
// with a back bar in place of the dock; its controls are on the page itself.
test("a phone lists the pages, opens one as a pushed screen, with its controls on the page", async ({ page }) => {
  await installMobilePages(page, [summary("p-lambda", null, "Lambda Labs"), summary("p-xm", "p-lambda", "xMatrix")]);
  await fixtureJson(page, "page-document", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/p-xm$/u, { page: {
    ...summary("p-xm", "p-lambda", "xMatrix"), body: "# xMatrix\n\n## Status\n\nShipping.\n",
    revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: NOW } } });
  await fixtureJson(page, "page-live", /\/pages\/[^/]+\/live$/u, { protocol: "xmatrix-page-v2.ticket",
    socketPath: "/ws/pages/space-personal/p-xm", canEdit: true, headRevision: 3 });
  await fixtureJson(page, "page-links", /\/page-links\?.*$/u, { links: [] });

  const { dock, list } = await openMobilePages(page);
  await expect(page.getByTestId("pages-view")).toHaveCount(0);

  await list.getByRole("button", { name: "xMatrix" }).click();
  await expect(page).toHaveURL(/page=p-xm/u);
  await expect(page.getByTestId("page-preview")).toContainText("Shipping.");
  await expect(page.locator(".app-topbar:not([aria-hidden=true])")).toContainText("xMatrix");
  const painted = await paintedMainTop(page);
  expect(painted.contentTop).toBeGreaterThanOrEqual(painted.titleBottom);
  await expect(dock).toBeHidden();

  const controls = page.getByTestId("page-controls");
  await expect(controls.getByRole("button", { name: "History" })).toBeVisible();
  await expect(controls.getByRole("button", { name: "Share" })).toBeVisible();

  await page.getByRole("button", { name: "Back to pages" }).click();
  await expect(list).toBeVisible();
  await expect(dock).toBeVisible();
  await expect(page).not.toHaveURL(/page=/u);
});

// Switching dock tabs must not rebuild each root: the panes stay mounted in
// one sliding track. The Pages list is the easiest to observe, because it is
// the one that used to be swapped out every time.
test("switching dock tabs keeps the Pages list mounted instead of reloading it", async ({ page }) => {
  await installMobilePages(page, [summary("p-lambda", null, "Lambda Labs")]);
  const { dock, list } = await openMobilePages(page);
  // A marker on the mounted node makes a rebuild observable.
  await list.evaluate((element) => element.setAttribute("data-dock-persist", "1"));

  await dock.getByRole("button", { name: "Flow" }).tap();
  await expect(dock.getByRole("button", { name: "Flow" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("page-list")).toHaveAttribute("data-dock-persist", "1");

  await dock.getByRole("button", { name: "Memory" }).tap();
  await expect(page.getByTestId("page-list")).toHaveAttribute("data-dock-persist", "1");
  await expect(list).toBeVisible();
});

// Like Notion, + opens an untitled page at once with its title focused, so typing
// names it; the page is made on its first write, from what is written (copy-on-write).
// No prompt or form: native shells decline prompts.
for (const entry of ["FAB", "first page", "sub-page", "stale tree"] as const) {
  test(`a phone opens an untitled page from the ${entry} and makes it once it is named`, async ({ page }) => {
    const parent = summary("p-lambda", null, "Lambda Labs");
    const initial = entry === "first page" ? [] : [parent];
    // A member sees the empty list; owners see the migration screen instead.
    const space = entry === "first page" ? { ...E2E_SPACE, ownerId: "another-user",
      members: E2E_SPACE.members.map((member) => ({ ...member, role: "member" })) } : E2E_SPACE;
    await installMobilePages(page, initial, space);
    await page.addInitScript(() => {
      window.prompt = () => { throw new Error("Native prompt is unavailable"); };
    });
    const created = summary("p-new", entry === "sub-page" ? parent.pageId : null, "Untitled");
    await fixtureRule(page, { id: "page-create", pattern: PAGE_TREE_PATTERN, method: "POST",
      responder: { kind: "deferred", json: { page: created } } });
    await fixtureJson(page, "new-document", /\/pages\/p-new$/u, { page: {
      ...created, body: "", revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: NOW } } },
    { method: "GET" });
    await fixtureJson(page, "page-live", /\/pages\/[^/]+\/live$/u, { protocol: "xmatrix-page-v2.ticket",
      socketPath: "/ws/pages/space-personal/p-new", canEdit: true, headRevision: 3 });
    await fixtureJson(page, "page-links", /\/page-links\?.*$/u, { links: [] });
    // The live session lets this person edit the empty page.
    await page.routeWebSocket(/\/ws\/pages\//u, (socket) => {
      socket.send(Buffer.from(encodePageSync((encoder) => syncProtocol.writeSyncStep1(encoder, pageDocument("")))));
      const notice = encoding.createEncoder();
      encoding.writeVarUint(notice, 2);
      encoding.writeVarString(notice, JSON.stringify({ type: "session", headRevision: 3, canEdit: true }));
      socket.send(Buffer.from(encoding.toUint8Array(notice)));
    });

    let create;
    if (entry === "first page") {
      await page.goto("/app", { waitUntil: "domcontentloaded" });
      await page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Memory" }).tap();
      create = page.getByRole("button", { name: "Create the first memory" });
    } else {
      const { list } = await openMobilePages(page);
      if (entry === "sub-page") {
        // A touch screen has no hover: resting a finger on the row opens its actions under it.
        const row = list.locator(".app-page-row").first();
        const box = (await row.boundingBox())!;
        await row.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, pointerId: 1,
          clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 });
        create = list.getByRole("toolbar").getByRole("button", { name: "New sub-page" });
        await expect(create).toBeVisible();
      } else create = page.locator(".app-mobile-create-fab");
    }
    // The document can be ready before the tree projection includes it.
    await fixtureJson(page, "updated-tree", PAGE_TREE_PATTERN,
      { pages: entry === "stale tree" ? initial : [...initial, created] }, { method: "GET" });
    await create.tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // It opens at once, untitled, with nothing made yet.
    await expect(page).toHaveURL(/page=new/u);
    await expect(page.getByRole("button", { name: "Back to pages", exact: true })).toBeVisible();
    const backBar = await page.locator(".app-topbar:not([aria-hidden=true])").boundingBox();
    const title = page.getByTestId("page-title");
    const titleBox = await title.boundingBox();
    expect(backBar).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(titleBox!.y).toBeGreaterThanOrEqual(backBar!.y + backBar!.height);
    await expect(page.getByTestId("page-editor").locator(".page-document")).toBeFocused();
    await expect(title).toHaveAttribute("data-placeholder", "Untitled");
    expect(await fixtureRequestBodies(page, "page-create")).toEqual([]);
    // Named, it is made under the page it was opened from, from its document: the name its heading gives it.
    await page.keyboard.type("New notes");
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await fixtureRequestBodies(page, "page-create")).length).toBe(1);
    const [made] = await fixtureRequestBodies(page, "page-create");
    expect(made).toMatchObject({ parentPageId: created.parentPageId });
    expect(startedMarkdown(made!.document)).toBe("# N\n");
    // Writing on while it is on its way does not make a second page.
    await expect(page.getByTestId("page-editor").locator("h1")).toHaveText("New notes");
    await page.keyboard.type("First line");
    await releaseFixture(page, "page-create");
    await expect(page).toHaveURL(/page=p-new/u);
    await expect(page.getByRole("button", { name: "Back to pages", exact: true })).toBeVisible();
    if (entry === "stale tree") {
      await page.getByRole("button", { name: "Back to pages", exact: true }).tap();
      await expect(page.getByTestId("page-list")).toBeVisible();
      await expect(page).not.toHaveURL(/page=p-new/u);
      return;
    }
    await expect(page.getByTestId("page-controls")).toBeVisible();
    expect(await fixtureRequestBodies(page, "page-create")).toHaveLength(1);
  });
}

test("a phone shows why a page could not be made, and writing on it tries again", async ({ page }) => {
  await installMobilePages(page, [summary("p-lambda", null, "Lambda Labs")]);
  await fixtureJson(page, "failed-create", PAGE_TREE_PATTERN, { error: "Could not create the page" },
    { method: "POST", status: 500 });
  await openMobilePages(page);
  await page.locator(".app-mobile-create-fab").tap();
  await expect(page.getByTestId("page-editor").locator(".page-document")).toBeFocused();
  await page.keyboard.type("Retry");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("pages-view")).toContainText("Couldn't create the page");
  await expect(page).toHaveURL(/page=new/u);
  await fixtureJson(page, "retry-create", PAGE_TREE_PATTERN,
    { page: summary("p-retry", null, "Retry") }, { method: "POST" });
  // What was written stays on the page, and words written a moment later make it (not one try per keystroke).
  await expect(page.getByTestId("page-editor").locator("h1")).toHaveText("Retry");
  await page.waitForTimeout(2_100);
  await page.keyboard.type("Notes");
  await expect(page).toHaveURL(/page=p-retry/u);
  expect(await fixtureRequestBodies(page, "failed-create")).toHaveLength(1);
  const retried = await fixtureRequestBodies(page, "retry-create");
  expect(retried).toHaveLength(1);
  expect(retried[0]).toMatchObject({ parentPageId: null });
  expect(startedMarkdown(retried[0]!.document)).toMatch(/^# Retry\n\nN/u);
});

test("a phone inserts a video inline into a Page via the media button and slash menu", async ({ page }) => {
  await installMobilePages(page, [summary("p-lambda", null, "Lambda Labs")]);
  const created = summary("p-video", null, "Untitled");
  await fixtureRule(page, { id: "video-page-create", pattern: PAGE_TREE_PATTERN, method: "POST",
    responder: { kind: "json", json: { page: created, seeded: true } } });
  await installPageMediaUploadFixtures(page, created);

  await openMobilePages(page);
  await page.locator(".app-mobile-create-fab").tap();
  const editor = page.getByTestId("page-editor").locator(".page-document");
  await expect(editor).toBeFocused();
  await expect(page.getByTestId("page-insert-media")).toBeVisible();

  await page.keyboard.type("/video");
  await expect(page.getByTestId("page-insert-menu")).toContainText("Photo or video");
  await page.keyboard.press("Escape");

  const input = page.getByTestId("page-media-file-input");
  await input.setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("00000018667479706d703432", "hex") });
  await expect.poll(async () => (await fixtureRequestBodies(page, "page-media-ref")).length).toBe(1);
  const [bound] = await fixtureRequestBodies(page, "page-media-ref");
  expect(bound).toMatchObject({ ownerKind: "page_media", ownerId: "p-video", visibilityScopeId: `space:${E2E_SPACE.id}` });
  await expect(page.getByTestId("page-media").locator("video")).toHaveCount(1);
  await expect(page.getByTestId("page-media-failure")).toHaveCount(0);
});

async function stubMobilePageDoc(page: Page, doc: ReturnType<typeof summary>, body: string) {
  await fixtureJson(page, `doc-${doc.pageId}`, new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${doc.pageId}$`, "u"), {
    page: { ...doc, body, revisionInfo: { revision: 3, kind: "edit", authors: [], conversationIds: [], createdAt: NOW } },
  });
}

function makeRecentFlows(count: number, prefix: string) {
  return Array.from({ length: count }, (_, index) => ({
    ...E2E_CHANNEL,
    id: `channel-${prefix}-${index + 1}`,
    name: `${prefix}-${index + 1}`,
    updatedAt: new Date(Date.parse(NOW) - index * 60_000).toISOString(),
  }));
}

test("phone nested Memory page exposes clickable parent chip and navigates up cleanly", async ({ page }) => {
  const lambda = summary("p-lambda", null, "Lambda Labs");
  const xm = summary("p-xm", "p-lambda", "xMatrix");
  await installMobilePages(page, [lambda, xm]);
  await stubMobilePageDoc(page, xm, "# xMatrix\n\n## Status\n\nMobile ready.\n");
  await stubMobilePageDoc(page, lambda, "# Lambda Labs\n\nCompany root.\n");
  await fixtureJson(page, "page-links", /\/page-links\?.*$/u, { links: [] });

  const { list } = await openMobilePages(page);
  await list.getByRole("button", { name: "xMatrix" }).click();
  await expect(page).toHaveURL(/page=p-xm/u);
  const parentChip = page.getByTestId("page-mobile-parent-chip");
  await expect(parentChip).toBeVisible();
  await expect(parentChip).toContainText("Lambda Labs");
  await parentChip.tap();
  await expect(page).toHaveURL(/page=p-lambda/u);
  await expect(page.getByTestId("page-preview")).toContainText("Company root.");
});

test("phone Flow list folds quiet older Flows behind Earlier flows and expands on tap", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: makeRecentFlows(32, "flow") });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });

  const toggle = page.getByTestId("mobile-flow-earlier-toggle");
  await toggle.scrollIntoViewIfNeeded();
  await expect(toggle).toContainText("Earlier flows (2)");
  await toggle.tap();
  await expect(page.getByTestId("mobile-flow-earlier-collapse")).toBeVisible();
});

test("phone Flow renders placed Memory live window with zero overflow and writes back to Memory truth", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const placedBlock = {
    blockId: "blk-mobile", containerId: E2E_CHANNEL.id, containerKind: "channel",
    homeContainerId: "p-plan", homeContainerKind: "page", isExternalPlacement: true,
    entityVersion: 2, body: "## Mobile Checklist\n\nShip iOS and Mobile Web.",
    headingSlug: "mobile-checklist", updatedAt: NOW, canEditContent: true, canMoveOrUnplace: true,
  };
  await fixtureJson(page, "container-blocks", /\/api\/xmatrix\/spaces\/[^/]+\/containers\/channel-general\/blocks$/u,
    { containerId: E2E_CHANNEL.id, blocks: [placedBlock] }, { method: "GET" });
  await fixtureJson(page, "patch-mobile-block", /\/api\/xmatrix\/spaces\/[^/]+\/containers\/channel-general\/blocks\/blk-mobile$/u,
    { kind: "edit", blockId: "blk-mobile", homeContainerId: "p-plan", entityVersion: 3, body: "## Mobile Checklist\n\nVerified on 390px.", updatedAt: NOW },
    { method: "PATCH" });

  await page.goto("/app/personal-sspaceperso/channels/general--channel-general", { waitUntil: "domcontentloaded" });
  const liveWindow = page.getByTestId("memory-live-window");
  await expect(liveWindow).toBeVisible();
  const overflow = await liveWindow.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await expect(liveWindow.getByTestId("memory-live-window-edit")).toHaveCount(0);
  await liveWindow.getByTestId("memory-live-window-body").tap();
  const editor = liveWindow.locator('[data-testid="memory-live-window-editor"] [data-live-block-editor="edit"]');
  await expect(editor).toBeVisible();
  await expect(liveWindow.locator("textarea")).toHaveCount(0);
  await editor.press("ControlOrMeta+a");
  await page.keyboard.type("## Mobile Checklist\nVerified on 390px.");
  await editor.press("ControlOrMeta+Enter");
  await expect.poll(async () => fixtureRequestBodies(page, "patch-mobile-block")).toEqual([
    expect.objectContaining({ body: "## Mobile Checklist\n\nVerified on 390px.", expectedVersion: 2, notifyAgents: true }),
  ]);
});

test("phone Memory page keeps live back gesture enabled and hides markdown # syntax until focused", async ({ page }) => {
  const lambda = summary("p-lambda", null, "Lambda Labs");
  const focus = summary("p-focus", null, "Focus Page");
  await installMobilePages(page, [lambda, focus]);
  await stubMobilePageDoc(page, focus, "# Focus Page\n\nRead cleanly without stray hash prefixes.\n");
  await fixtureJson(page, "page-links", /\/page-links\?.*$/u, { links: [] });

  const { list } = await openMobilePages(page);
  await list.getByRole("button", { name: "Focus Page" }).click();
  await expect(page).toHaveURL(/page=p-focus/u);
  await expect(page.locator(".app-mobile-pushed-page")).toBeVisible();

  // Wait for any forward push transition to settle, then verify iOS edge-swipe uses live in-page transition.
  await expect(page.locator("[data-list-transition]")).toHaveCount(0);
  const canSwipeBack = await page.evaluate(() => {
    const gesture = (window as Window & { __xmatrixBackGesture?: { begin: () => boolean; end: (back: boolean, speed: number) => void } }).__xmatrixBackGesture;
    if (!gesture) return false;
    const ok = gesture.begin();
    if (ok) gesture.end(false, 0);
    return ok;
  });
  expect(canSwipeBack).toBe(true);
  await expect(page.locator("[data-list-transition]")).toHaveCount(0);

  // Even if a syntax marker widget exists in an editable document, unfocused browsing keeps it hidden.
  const hiddenWhenUnfocused = await page.evaluate(() => {
    const doc = document.querySelector<HTMLElement>(".page-document");
    if (!doc) return false;
    const prevEditable = doc.dataset.editable;
    doc.dataset.editable = "true";
    const probe = document.createElement("span");
    probe.className = "page-md-syntax";
    probe.textContent = "# ";
    doc.prepend(probe);
    const display = getComputedStyle(probe).display;
    probe.remove();
    if (prevEditable === undefined) delete doc.dataset.editable;
    else doc.dataset.editable = prevEditable;
    return display === "none";
  });
  expect(hiddenWhenUnfocused).toBe(true);
});

test("phone Agents -> Flow tab switch keeps all recent Flow rows mounted and shows + FAB immediately", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: makeRecentFlows(12, "recent-flow") });
  await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
  const flowList = page.getByTestId("mobile-flow-list");
  await expect(flowList.locator(".app-mobile-channel-flat-node")).toHaveCount(12);

  const dock = page.getByRole("navigation", { name: "Primary" });
  await dock.getByRole("button", { name: "Agents" }).tap();
  await expect(dock.getByRole("button", { name: "Agents" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".app-mobile-create-fab")).toHaveCount(0);

  // Tapping Flow from Agents mounts the + FAB immediately and preserves all 12 rows without collapsing to 1.
  const atSwitch = await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('nav[aria-label="Primary"] button[aria-label="Flow"]')?.click();
    return {
      rows: document.querySelectorAll('[data-testid="mobile-flow-list"] .app-mobile-channel-flat-node').length,
    };
  });
  expect(atSwitch.rows).toBe(12);
  await expect(page.locator(".app-mobile-create-fab")).toBeVisible();
  await expect(flowList.locator(".app-mobile-channel-flat-node")).toHaveCount(12);
});
