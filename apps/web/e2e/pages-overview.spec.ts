import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { fixtureChannelCreate, fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_SPACE, installWorkspaceStubs } from "./workspace-fixtures";

/**
 * The Overview (docs/design/pages-overview.md): the Pages area's first entry and, on a desktop, where it
 * lands. It tells what changed, a briefing for each of the reader's days drawn as a board; what waits on the
 * reader is answered where it stands, a problem is checked off, and leaving records how far the reader has seen.
 */

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const page = (pageId: string, title: string, position: string, changed: { at?: string; head?: number } = {}) => ({ pageId,
  parentPageId: null, title, position, accessMode: "open", headRevision: changed.head ?? 3, agentSuggestOnly: false, canEdit: true,
  updatedAt: changed.at ?? ago(0), publishedAt: null,
  summary: { text: `${title} stands`, revision: changed.head ?? 3, at: changed.at ?? ago(0) } });
const result = (pageId: string, title: string, revision: number, kind: string, text: string, minutes: number, block?: string) => ({
  pageId, title, revision, kind, text, block: block ? { id: block.toLowerCase(), title: block } : null, createdAt: ago(minutes),
  authors: [{ kind: "agent", id: "i-1", label: "codex:2" }], conversationIds: [] });

const waiting = { ...E2E_CHANNEL, id: "channel-waiting", name: "design", messageCount: 5, historyHeadSequence: 5, readSequence: 0,
  attention: { channelId: "channel-waiting", unreadAttentionCount: 1, lastMessageId: "waiting-mention", lastMessageSequence: 3,
    primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: E2E_CHANNEL.updatedAt,
    lastMessage: { messageId: "waiting-mention", from: { kind: "agent", label: "claude:3" },
      // Earlier today, whatever the hour: the row reads it as a time, not "Yesterday".
      bodyPreview: "Which headline ships?", sentAt: ago(Math.min(30, (Date.now() - new Date().setHours(0, 0, 0, 0)) / 60_000)) } } };

const OVERVIEW = {
  seenAt: ago(600),
  results: [
    result("p-relay", "Relay", 9, "shipped", "Search is on beta", 20, "Status"),
    result("p-relay", "Relay", 8, "problem", "Import fails on files over 10 MB", 45, "Risks"),
    result("p-plan", "Plan", 4, "decided", "Pricing stays monthly", 90),
    result("p-plan", "Plan", 2, "number", "Sign-ups rose from 40 to 55", 60 * 30),
  ],
  handled: [],
};
/** Two pages changed since the reader last looked, one three days ago, and one not within the week. */
const RELAY_CHANGED = ago(20);
const PAGES = [page("p-relay", "Relay", "A", { at: RELAY_CHANGED, head: 9 }), page("p-plan", "Plan", "B", { at: ago(90), head: 4 }),
  page("p-notes", "Notes", "C", { at: ago(60 * 24 * 3), head: 2 }), page("p-archive", "Archive", "D", { at: ago(60 * 24 * 9), head: 1 })];
/** How far the reader has seen once they leave: the newest change the Overview showed them. */
const THROUGH = [RELAY_CHANGED, OVERVIEW.results[0]!.createdAt].sort().at(-1)!;
/**
 * A day's briefing as the Hub answers it: the writer's words, its parts named. One page it names is not in the
 * reader's tree.
 */
const BRIEFING = { lead: "A lot shipped, but sign-ups are flat.",
  items: [
    { topic: "Relay", tone: "risk", figures: ["actives 2→1"], pages: ["p-relay", "p-gone"],
      body: "Search went to beta and nobody new came.\n\nI would fix the first run before more features." },
    { topic: "Plan", tone: "win", figures: [], body: "Pricing stays monthly.", pages: ["p-plan"] },
  ],
  notes: [{ label: "Costs", text: "Hosting fell by a third.", pages: ["p-notes"] }],
  calls: [{ title: "Pick the launch date", text: "Two weeks are open; I would take the later one.", urgency: "now", pages: ["p-plan"] }],
  pages: [{ pageId: "p-relay", title: "Relay", at: RELAY_CHANGED }, { pageId: "p-plan", title: "Plan", at: ago(90) }],
  writtenAt: ago(25) };
const REQUEST = { channelId: E2E_CHANNEL.id, messageId: "norn:r1abcdef:1", deliveredAt: ago(120), pageId: "p-plan", pageName: "Plan",
  card: { ref: "r1abcdef", verb: "choose", holder: "@Tester", holderUserId: "e2e-user", text: "Publish the changelog today?",
    about: null, context: null, options: ["Hold", "PublishNow"], by: null, asker: "claude:1", otherwise: null, delegatedBy: null } };

/** A question left unanswered for weeks, with no deadline: it is still open, and listed after what is new. */
const OLD_REQUEST = { ...REQUEST, messageId: "norn:r0oldold:1", deliveredAt: ago(60 * 24 * 16),
  card: { ...REQUEST.card, ref: "r0oldold", verb: "confirm", text: "Merge the font change as in the picture above?", options: [] } };

async function stubOverview(browser: Page, options: { overview?: unknown; requests?: unknown[]; briefing?: unknown; machineDaemons?: unknown[]; channels?: unknown[] } = {}) {
  await installWorkspaceStubs(browser, {
    spaces: [E2E_SPACE],
    channels: (options.channels as typeof E2E_CHANNEL[] | undefined) ?? [E2E_CHANNEL, waiting],
    ...(options.machineDaemons ? { machineDaemons: options.machineDaemons } : {}),
  });
  await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u,
    { pages: PAGES });
  await fixtureJson(browser, "page-overview", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview$/u, options.overview ?? OVERVIEW,
    { method: "GET" });
  await fixtureJson(browser, "waiting-requests", /\/api\/xmatrix\/spaces\/[^/]+\/norn-requests$/u,
    { requests: options.requests ?? [REQUEST] });
  await fixtureJson(browser, "request-answer", /\/api\/xmatrix\/channels\/[^/]+\/norn-requests\/[^/]+\/answer$/u,
    { status: "running" }, { method: "POST" });
  await fixtureJson(browser, "overview-handled", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/handled$/u, { handled: true },
    { method: "PUT" });
  await fixtureJson(browser, "overview-seen", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/seen$/u, { seenAt: ago(0) },
    { method: "PUT" });
  await fixtureJson(browser, "page-briefing", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/briefing$/u,
    options.briefing ?? { state: "written", briefing: BRIEFING }, { method: "POST" });
}

/** A desktop's Overview entry sits hoisted at the top of the unified sidebar. */
async function openDesktopPages(browser: Page) {
  await browser.setViewportSize({ width: 1440, height: 900 });
  await stubOverview(browser);
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
}

test.describe("on a desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("the Pages area lands on the Overview, where what waits is answered and a problem checked off", async ({ page: browser }) => {
    await openDesktopPages(browser);

    // Its prominent two-line row leads the unified sidebar flush above Flow and Memory, flat and full-width.
    const sidebar = browser.getByTestId("unified-flow-memory-sidebar");
    const tree = browser.getByTestId("page-tree");
    const row = sidebar.getByTestId("page-overview-row");
    const flowHeader = sidebar.getByTestId("flow-section-header");
    await expect(row).toContainText("Overview");
    await expect(row.locator(".app-page-row-title-line"), "no bare number: each count says what it counts").toHaveText("Overview");
    await expect(row, "what changed leads: it is what the Overview is for").toContainText("2 changed · 2 need you · 1 problem");
    await expect(tree).not.toContainText("Recent changes");
    const [rowBox, flowBox, pageBox] = await Promise.all([
      row.boundingBox(),
      flowHeader.boundingBox(),
      tree.locator(".app-page-row").first().boundingBox(),
    ]);
    expect(Math.abs(rowBox!.y + rowBox!.height - flowBox!.y), "Overview highlight sits flush above the Flow band").toBeLessThanOrEqual(0.5);
    expect(rowBox!.height).toBeGreaterThanOrEqual(84);
    expect(rowBox!.height).toBeGreaterThan(pageBox!.height + 20);
    expect(rowBox!.width, "it runs the list's width like any row").toBeCloseTo(pageBox!.width, 0);
    await expect(row).toHaveCSS("border-radius", "0px");
    await expect(row.locator(".app-list-row-title")).toHaveCSS("font-size", "22px");
    const titleOverflow = await row.locator(".app-list-row-title").evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(titleOverflow, "Overview title is never truncated by counts").toBe(false);

    // The view is a board, not a page: no title line, no editor; what changed is told in the wide column, what waits beside it.
    const view = browser.getByTestId("pages-overview");
    await expect(view).toBeVisible();
    await expect(browser.getByTestId("page-editor")).toHaveCount(0);
    await expect(view.getByTestId("overview-left")).toHaveText("3to handle");
    const [todo, changed] = await Promise.all([view.getByTestId("overview-todo").boundingBox(),
      view.getByTestId("overview-briefings").boundingBox()]);
    expect(todo!.x, "what waits stands beside what changed, which leads").toBeGreaterThan(changed!.x + changed!.width - 1);
    expect(changed!.width, "what changed has the wider column").toBeGreaterThan(todo!.width);
    const [told, rightHead] = await Promise.all([view.getByRole("heading", { level: 2, name: "Last 24 hours" }).boundingBox(),
      view.getByRole("heading", { level: 2, name: /^Suggested actions/u }).boundingBox()]);
    expect(Math.abs(told!.y + told!.height / 2 - (rightHead!.y + rightHead!.height / 2)), "the two columns' first lines stand level").toBeLessThanOrEqual(3);
    await expect(view.getByTestId("overview-request")).toContainText("Publish the changelog today?");
    await expect(view.getByTestId("overview-wait")).toContainText("Which headline ships?");
    await expect(view.getByTestId("overview-problem")).toContainText("Import fails on files over 10 MB");
    // What changed is told as a pyramid: the last 24 hours on top, then the last 7 days, 30 days and year, each one
    // briefing of the whole stretch, named by what it covers. The three narrower ones are asked for as the Overview
    // opens; the year waits to be opened.
    const days = view.getByTestId("overview-briefing");
    await expect(days.getByRole("heading", { level: 2 })).toHaveText(["Last 24 hours", "Last 7 days", "Last 30 days", "Last year"]);
    await expect(view.locator("[data-testid='overview-briefing'][data-state='written']")).toHaveCount(3);
    await expect(view.locator("[data-testid='overview-briefing'][data-state='closed']")).toHaveCount(1);
    const asked = async () => await fixtureRequestBodies(browser, "page-briefing") as Array<{ from: string; to: string;
      offsetMinutes: number; timeZone: string }>;
    await expect.poll(async () => (await asked()).length).toBe(3);
    // Each stretch ends with the hour, so it is the same all that hour, and says the reader's time zone, which the
    // Hub tells the writer the stretch in.
    const clock = await browser.evaluate(() => ({ offset: 0 - new Date().getTimezoneOffset(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone }));
    const stretches = await asked();
    expect(stretches.map((stretch) => (Date.parse(stretch.to) - Date.parse(stretch.from)) / 3_600_000).sort((a, b) => a - b)).toEqual([24, 168, 720]);
    for (const stretch of stretches) {
      expect(Date.parse(stretch.to) % 3_600_000).toBe(0);
      expect([stretch.offsetMinutes, stretch.timeZone]).toEqual([clock.offset, clock.zone]);
    }
    // They are already written when the Overview opens. Every stretch runs up to now, so each says as of when it is told.
    await expect(days.nth(0).getByTestId("overview-briefing-as-of")).toHaveText(/^as of \d{1,2}:\d\d( [AP]M)?$/u);
    await expect(days.nth(1).getByTestId("overview-briefing-as-of")).toHaveText(/^as of /u);
    // It is drawn as a board, not a document: a band for what the stretch comes to, a block for each thing told at length
    // with how it weighs and the figures that carry it, a line for a smaller thing, and what waits on the reader apart.
    const panels = view.getByTestId("overview-briefing-panel");
    const today = panels.nth(0);
    await expect(view.locator(".page-document, .ProseMirror")).toHaveCount(0);
    await expect(today.getByTestId("overview-briefing-lead")).toHaveText("A lot shipped, but sign-ups are flat.");
    const items = today.getByTestId("overview-briefing-item");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toHaveAttribute("data-tone", "risk");
    await expect(items.nth(0).getByRole("img", { name: "At risk" })).toBeVisible();
    await expect(items.nth(0).getByRole("heading", { level: 3 })).toHaveText("Relay");
    await expect(items.nth(0).getByTestId("overview-briefing-figure")).toHaveText(["actives 2→1"]);
    await expect(items.nth(0).locator("p")).toHaveText(["Search went to beta and nobody new came.", "I would fix the first run before more features."]);
    await expect(items.nth(1)).toHaveAttribute("data-tone", "win");
    // A page it draws on is a chip that opens it; one the reader's tree does not hold is not drawn.
    await expect(items.nth(0).getByTestId("overview-briefing-page")).toHaveText(["Relay"]);
    await expect(today.getByTestId("overview-briefing-notes")).toContainText("CostsHosting fell by a third.");
    // Suggested actions are lifted once into the right-hand rail instead of repeating in each stretch.
    await expect(today.getByTestId("overview-briefing-calls")).toHaveCount(0);
    const calls = view.getByTestId("overview-todo").getByTestId("overview-briefing-calls");
    await expect(calls).toHaveCount(1);
    await expect(view.getByTestId("overview-todo")).toContainText("Suggested actions");
    await expect(calls).toContainText("Pick the launch dateNow");
    await expect(calls.getByTestId("overview-briefing-page")).toHaveText(["Plan"]);
    // What it was written from is one line, and opens to the pages.
    await today.getByTestId("overview-briefing-pages").click();
    await expect(today.locator("ul.columns-2").getByRole("button")).toHaveText(["Relay", "Plan"]);
    // The year is asked for when its line is opened; clicking it again folds it once in view.
    await days.nth(3).getByRole("button").first().click();
    await expect(days.nth(3)).toHaveAttribute("data-state", "written");
    await expect.poll(async () => (await asked()).length).toBe(4);
    await expect(panels.nth(3).getByTestId("overview-briefing-lead")).toBeVisible();
    await days.nth(3).getByRole("button").first().click();
    await expect(panels.nth(3).getByTestId("overview-briefing-lead")).toHaveCount(0);
    await expect(view.getByRole("tablist"), "there is no range to pick: nothing here starts out empty").toHaveCount(0);
    await browser.screenshot({ path: test.info().outputPath("overview-desktop.png") });

    // A request is answered on its own row, with the option as the program wrote it.
    await view.getByTestId("overview-request").getByRole("button", { name: "Hold" }).click();
    await expect.poll(async () => await fixtureRequestBodies(browser, "request-answer")).toEqual([{ outcome: "answered", text: "Hold" }]);
    await expect(view.getByTestId("overview-receipt").first()).toContainText("You answered Hold");
    await expect(view.getByTestId("overview-left"), "handled here, it no longer counts as left").toHaveText("2to handle");
    await expect(view.getByTestId("overview-strip")).toContainText("1 handled");

    // A problem that needs nothing is checked off, and the Hub hears which result that was.
    await view.getByTestId("overview-problem").getByRole("button", { name: "Got it" }).click();
    await expect.poll(async () => await fixtureRequestBodies(browser, "overview-handled")).toEqual([{ pageId: "p-relay", revision: 8 }]);
    await expect(view.getByTestId("overview-receipt").last()).toHaveText("Got it");
    await expect(view.getByTestId("overview-left")).toHaveText("1to handle");
    // What waits in a conversation is marked done from here too, and then nothing is left.
    await view.getByTestId("overview-wait").getByRole("button", { name: "Done" }).click();
    await expect(view.getByTestId("overview-receipt")).toHaveCount(3);
    await expect(view.getByTestId("overview-strip")).toContainText("All caught up");
    await expect(view.getByTestId("overview-strip")).toContainText("3 handled");

    // Turning away from the tab records how far was seen, and what was new stays listed for the rest of the visit.
    const turn = (state: string) => browser.evaluate((visibility) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
    await turn("hidden");
    await expect.poll(async () => await fixtureRequestBodies(browser, "overview-seen")).toEqual([{ through: THROUGH }]);
    await turn("visible");
    await expect(today.getByTestId("overview-briefing-lead")).toBeVisible();

    // A page the briefing draws on opens from its chip. Leaving says nothing again: nothing newer was shown.
    await items.nth(0).getByTestId("overview-briefing-page").click();
    await expect(browser).toHaveURL(/page=p-relay/u);
    await expect(view).toHaveCount(0);
    expect(await fixtureRequestBodies(browser, "overview-seen")).toHaveLength(1);
  });

  test("leaving the Overview records how far its reader has seen", async ({ page: browser }) => {
    await openDesktopPages(browser);
    await expect(browser.getByTestId("pages-overview").getByTestId("overview-briefing-lead").first()).toBeVisible();
    expect(await fixtureRequestBodies(browser, "overview-seen")).toHaveLength(0);
    await browser.getByTestId("page-tree").locator(".app-page-row-title").first().click();
    await expect.poll(async () => await fixtureRequestBodies(browser, "overview-seen")).toEqual([{ through: THROUGH }]);
  });

  test("with nothing changed and nothing left, the row and the board say so", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u,
      { pages: [page("p-relay", "Relay", "A", { at: ago(60 * 24 * 9) })] });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
    const row = browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row");
    await expect(row).toContainText("All caught up");
    const view = browser.getByTestId("pages-overview");
    await expect(view.getByTestId("overview-clear")).toContainText("Nothing left to handle.");
    await expect(view.getByTestId("overview-strip")).toContainText("All caught up");
    const panels = view.getByTestId("overview-briefing-panel");
    await expect(panels.nth(0)).toContainText("Nothing changed in the last 24 hours.");
    await expect(panels.nth(1)).toContainText("Nothing changed in the last 7 days.");
    // A page is still one click away, and the Overview's row gives the selection back.
    await browser.getByTestId("page-tree").locator(".app-page-row-title").first().click();
    await expect(browser).toHaveURL(/page=p-relay/u);
    await expect(row).not.toHaveClass(/app-page-row-selected/u);
    await row.click();
    await expect(browser).toHaveURL(/page=overview/u);
    await expect(view).toBeVisible();
  });

  test("selecting text in a briefing or Suggested actions opens Discuss and docks a conversation with cited pages", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await stubOverview(browser);
    const created = { ...E2E_CHANNEL, id: "channel-briefing-discuss", name: "“Search went to beta and nobody new came.”" };
    await fixtureChannelCreate(browser, "channel-create", created);
    await fixtureJson(browser, "link-create", /\/api\/xmatrix\/spaces\/[^/]+\/page-links$/u, { link: {
      linkId: "link-1", conversationId: created.id, pageId: "p-relay", source: "manual",
      createdAt: ago(0), lastSeenAt: ago(0), anchor: null, resolvedAt: null } }, { method: "POST" });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();

    const selectText = (locator: ReturnType<Page["locator"]>) => locator.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });

    const view = browser.getByTestId("pages-overview");
    const firstParagraph = view.getByTestId("overview-briefing-item").first().locator("p").first();
    await expect(firstParagraph).toBeVisible();
    await selectText(firstParagraph);
    const menu = browser.getByTestId("overview-briefing-selection-menu");
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: "Discuss" }).click();

    const beside = browser.getByTestId("page-conversation");
    await expect(beside).toBeVisible();
    await expect(browser).toHaveURL(/page=overview&conversation=[^&]+/u);
    const firstConvId = new URL(browser.url()).searchParams.get("conversation");
    expect(firstConvId).toBeTruthy();
    await expect.poll(async () => await fixtureRequestBodies(browser, "link-create")).toEqual([
      { conversationId: firstConvId, pageId: "p-relay", source: "manual" },
    ]);
    await expect(beside).toContainText("Search went to beta and nobody new came.");
    await browser.keyboard.press("Escape");
    await expect(beside).toHaveCount(0);

    // Selecting text inside right-hand Suggested actions also opens Discuss and links its cited page.
    await selectText(view.getByTestId("overview-briefing-calls").locator("p").first());
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: "Discuss" }).click();
    await expect(beside).toBeVisible();
    await expect(browser).toHaveURL(/page=overview&conversation=[^&]+/u);
    const secondConvId = new URL(browser.url()).searchParams.get("conversation");
    expect(secondConvId).toBeTruthy();
    await expect.poll(async () => (await fixtureRequestBodies(browser, "link-create")).length).toBe(2);
    expect((await fixtureRequestBodies(browser, "link-create"))[1]).toEqual({ conversationId: secondConvId, pageId: "p-plan", source: "manual" });
  });

  test("the right-hand rail shows live System status when machines are present and omits the empty placeholder", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await stubOverview(browser, {
      overview: { seenAt: ago(600), results: [], handled: [] },
      requests: [],
      briefing: { state: "none" },
      machineDaemons: [
        { daemonId: "d-1", userId: "e2e-user", machineId: "mac-studio", machineName: "Mac Studio", name: "Mac Studio",
          status: "online", activeRuns: 2, updatedAt: ago(1), metadata: {} },
        { daemonId: "d-2", userId: "e2e-user", machineId: "mac-mini", machineName: "Mac Mini", name: "Mac Mini",
          status: "offline", activeRuns: 0, updatedAt: ago(60), metadata: {} },
      ],
    });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
    const view = browser.getByTestId("pages-overview");
    const statusCard = view.getByTestId("overview-system-status");
    await expect(statusCard).toBeVisible();
    await expect(statusCard).toContainText("System status");
    await expect(statusCard).toContainText("1/2 online");
    await expect(statusCard).toContainText("Mac Studio");
    await expect(statusCard).toContainText("Mac Mini");
    await expect(view.getByTestId("overview-clear")).toHaveCount(0);
  });
});

test.describe("a briefing behind, or not yet written", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("pages that moved on are written of in the background: the reader has what is written, as of when, and then the new one", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await stubOverview(browser, { briefing: { state: "written", briefing: BRIEFING, behind: "writing" } });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
    const view = browser.getByTestId("pages-overview");
    const days = view.getByTestId("overview-briefing");
    const panels = view.getByTestId("overview-briefing-panel");
    const today = days.first();
    const todayPanel = panels.first();
    // Nothing is waited for: what was last written is shown whole, and says it is being written again.
    await expect(today).toHaveAttribute("data-state", "written");
    await expect(today).toHaveAttribute("data-behind", "writing");
    await expect(todayPanel.getByTestId("overview-briefing-lead")).toHaveText("A lot shipped, but sign-ups are flat.");
    await expect(today.getByTestId("overview-briefing-as-of")).toHaveText(/^as of \d{1,2}:\d\d( [AP]M)? · being updated…$/u);
    await expect(todayPanel.getByRole("status")).toHaveCount(0);
    // A wider stretch says as of when too.
    await expect(days.nth(1).getByTestId("overview-briefing-as-of")).toContainText("as of");
    // The new one takes its place when the Hub has written it: the reader does nothing.
    await expect.poll(async () => (await fixtureRequestBodies(browser, "page-briefing")).length, { timeout: 15_000 }).toBeGreaterThan(3);
    await fixtureJson(browser, "page-briefing", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/briefing$/u,
      { state: "written", briefing: { ...BRIEFING, lead: "Sign-ups moved after the first-run fix.", writtenAt: ago(0) } }, { method: "POST" });
    await expect(todayPanel.getByTestId("overview-briefing-lead")).toHaveText("Sign-ups moved after the first-run fix.", { timeout: 15_000 });
    await expect(today).not.toHaveAttribute("data-behind");
    await expect(today.getByTestId("overview-briefing-as-of")).toHaveText(/^as of \d{1,2}:\d\d( [AP]M)?$/u);
  });

  test("a stretch never written says it is being written, and one no Machine can write says so and lists its pages", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await stubOverview(browser, { briefing: { state: "writing", pages: BRIEFING.pages } });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
    const view = browser.getByTestId("pages-overview");
    const today = view.getByTestId("overview-briefing").first();
    const todayPanel = view.getByTestId("overview-briefing-panel").first();
    await expect(today).toContainText("being written…");
    await expect(todayPanel.getByRole("status", { name: "Writing the briefing of the last 24 hours" })).toBeVisible();
    await expect(todayPanel.getByTestId("overview-briefing-lead")).toHaveCount(0);

    await fixtureJson(browser, "page-briefing", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/briefing$/u,
      { state: "unwritten", pages: BRIEFING.pages }, { method: "POST" });
    await expect(today).toHaveAttribute("data-state", "unwritten", { timeout: 15_000 });
    await expect(todayPanel).toContainText("This briefing could not be written just now");
    await expect(todayPanel.getByTestId("overview-briefing-pages")).toHaveText("Written from 2 pages that changed");
  });

  test("expanding upper stretches docks lower stretch headings at the bottom instead of pushing them off-screen", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 640 });
    const tall = {
      ...BRIEFING,
      items: Array.from({ length: 6 }, (_, index) => ({
        topic: `Topic ${index + 1}`, tone: "note" as const, figures: [`#${index + 1}`], pages: ["p-relay"],
        body: "First paragraph with enough detail to push subsequent stretches past the viewport height.\n\nSecond paragraph confirming the stretch spans well beyond one screen.",
      })),
    };
    await stubOverview(browser, { briefing: { state: "written", briefing: tall } });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
    const view = browser.getByTestId("pages-overview");
    const headers = view.getByTestId("overview-briefing");
    const panels = view.getByTestId("overview-briefing-panel");
    await expect(panels.nth(0).getByTestId("overview-briefing-item")).toHaveCount(6);

    // Lower stretch headings stay docked inside the bottom of the scroll viewport rather than pushed below it.
    const scrollerBox = await view.locator(".app-page-article").boundingBox();
    const [h0, h1, h2, h3] = await Promise.all([0, 1, 2, 3].map((i) => headers.nth(i).boundingBox()));
    expect(h0!.y, "Last 24 hours stands at the top of the column").toBeCloseTo(scrollerBox!.y, 0);
    expect(h3!.y + h3!.height, "Last year docks flush at the bottom of the viewport").toBeCloseTo(scrollerBox!.y + scrollerBox!.height, 0);
    expect(h2!.y + h2!.height, "Last 30 days stacks directly above Last year").toBeCloseTo(h3!.y, 0);
    expect(h1!.y + h1!.height, "Last 7 days stacks directly above Last 30 days").toBeCloseTo(h2!.y, 0);
    // Stacked stretch headings stay flat paper strips separated by visible 1px hairlines, without drop shadows.
    const headingStyles = await headers.evaluateAll((els) =>
      els.map((el) => {
        const computed = getComputedStyle(el);
        return {
          boxShadow: computed.boxShadow,
          borderTopWidth: computed.borderTopWidth,
          borderTopColor: computed.borderTopColor,
        };
      }),
    );
    expect(headingStyles.map((s) => s.boxShadow), "stretch headings carry no drop shadow").toEqual(["none", "none", "none", "none"]);
    expect(headingStyles.slice(1).map((s) => s.borderTopWidth), "lower stretch headings separate with a 1px paper hairline").toEqual(["1px", "1px", "1px"]);
    for (const style of headingStyles.slice(1)) {
      expect(style.borderTopColor, "paper hairline is visible rather than stripped to transparent").not.toBe("rgba(0, 0, 0, 0)");
    }
    await browser.screenshot({ path: test.info().outputPath("overview-sticky-docked.png") });

    // Clicking a bottom-docked open heading jumps straight to its stretch instead of collapsing it off-screen.
    await headers.nth(1).getByRole("button").click();
    await expect.poll(async () => {
      const [top0, top1, panel1] = await Promise.all([headers.nth(0).boundingBox(), headers.nth(1).boundingBox(), panels.nth(1).boundingBox()]);
      return Math.abs(top1!.y - (top0!.y + top0!.height)) <= 2 && Math.abs(panel1!.y - (top1!.y + top1!.height)) <= 2;
    }).toBe(true);
    await expect(headers.nth(1).getByRole("button")).toHaveAttribute("aria-expanded", "true");
    // Clicking it again once in view folds it.
    await headers.nth(1).getByRole("button").click();
    await expect(headers.nth(1).getByRole("button")).toHaveAttribute("aria-expanded", "false");

    // Clicking a top-docked open heading whose body was scrolled above jumps back to it.
    await headers.nth(0).getByRole("button").click();
    await expect.poll(async () => await view.locator(".app-page-article").evaluate((el) => el.scrollTop)).toBe(0);
    await expect(headers.nth(0).getByRole("button")).toHaveAttribute("aria-expanded", "true");
  });
});

test.describe("what waits, opened", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("a row says where and when it was asked, opens its conversation beside the list, and closing it comes back", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await stubOverview(browser, { requests: [OLD_REQUEST, REQUEST] });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
    const view = browser.getByTestId("pages-overview");
    // The Overview is named in the URL, as a page a desktop lands on is: what opens beside it has a place to come back to.
    await expect(browser).toHaveURL(/page=overview/u);

    // What was asked this week stands open, the newest first. What was asked before it is folded under one line,
    // and is not counted as left: a question left for weeks does not stand in front of the week.
    const rows = view.locator("[data-testid='overview-request'], [data-testid='overview-wait']");
    await expect(rows).toHaveCount(2);
    await expect(view.getByTestId("overview-left")).toHaveText("3to handle");
    const older = view.getByTestId("overview-older");
    await expect(older).toHaveText("1 asked more than a week ago");
    await expect(older).toHaveAttribute("aria-expanded", "false");
    await older.click();
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("Which headline ships?");
    await expect(rows.nth(1)).toContainText("Publish the changelog today?");
    await expect(rows.nth(2)).toContainText("Merge the font change as in the picture above?");
    // Each says which conversation it is in, who asked, and when: today a time, weeks ago a date.
    await expect(rows.nth(0).getByTestId("overview-need-meta")).toHaveText(/^design·claude:3·\d{2}:\d{2}$/u);
    await expect(rows.nth(1).getByTestId("overview-need-meta")).toHaveText(new RegExp(`^${E2E_CHANNEL.name}·claude:1·`, "u"));
    await expect(rows.nth(2).getByTestId("overview-need-meta")).toHaveText(/·\d{1,2}\/\d{1,2}$/u);

    // The row is one sentence out of a conversation: it opens that conversation beside the list, which stays.
    await rows.nth(2).getByRole("button", { name: "Merge the font change as in the picture above?" }).click();
    const beside = browser.getByTestId("page-conversation");
    await expect(beside).toBeVisible();
    await expect(browser).toHaveURL(new RegExp(`page=overview.*${E2E_CHANNEL.id}`, "u"));
    await expect(rows.nth(2)).toHaveAttribute("data-open", "true");
    await expect(rows.nth(1), "the other request in that conversation is not the one opened").not.toHaveAttribute("data-open", "true");
    await expect(rows.nth(0)).not.toHaveAttribute("data-open", "true");
    await expect(view.getByTestId("overview-todo")).toBeVisible();
    const [board, conversation] = await Promise.all([view.boundingBox(), beside.boundingBox()]);
    expect(conversation!.x, "the conversation stands beside the board, not over it").toBeGreaterThanOrEqual(board!.x + board!.width - 1);
    await browser.screenshot({ path: test.info().outputPath("overview-opened.png") });

    // Another row replaces what is open; anywhere on a row opens it, its own controls excepted.
    await rows.nth(0).click({ position: { x: 8, y: 8 } });
    await expect(browser).toHaveURL(/channel-waiting/u);
    await expect(rows.nth(0)).toHaveAttribute("data-open", "true");
    await expect(rows.nth(2)).not.toHaveAttribute("data-open", "true");

    // Its ✕ closes it and the board is as it was; Escape does the same.
    await beside.getByRole("button", { name: "Close the conversation" }).click();
    await expect(beside).toHaveCount(0);
    await expect(browser).not.toHaveURL(/channel-waiting/u);
    await expect(rows).toHaveCount(3);
    await rows.nth(1).click({ position: { x: 8, y: 8 } });
    await expect(beside).toBeVisible();
    await browser.keyboard.press("Escape");
    await expect(beside).toHaveCount(0);
    await expect(view).toBeVisible();

    // A question that no longer matters is declined from its row.
    await rows.nth(2).getByRole("button", { name: "Decline" }).click();
    await expect.poll(async () => await fixtureRequestBodies(browser, "request-answer")).toEqual([{ outcome: "refused", text: "Declined" }]);
    await expect(view.getByTestId("overview-receipt")).toHaveText("You declined");
    await expect(beside, "a control on the row does not open it").toHaveCount(0);
    await expect(view.getByTestId("overview-left")).toHaveText("3to handle");
  });

  test("a page opened from the Overview goes back to it", async ({ page: browser }) => {
    await openDesktopPages(browser);
    const view = browser.getByTestId("pages-overview");
    await view.getByTestId("overview-briefing-page").first().click();
    await expect(browser).toHaveURL(/page=p-relay/u);
    await expect(view).toHaveCount(0);
    await browser.goBack();
    await expect(browser).toHaveURL(/page=overview/u);
    await expect(view).toBeVisible();
  });

  test("Overview renders rich Markdown ask cards with header, rich options, inline code/bold, more detail, Other, and freeform Write", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    const richAskRequest = {
      channelId: E2E_CHANNEL.id,
      messageId: "norn:r59q3zmttvs:0",
      deliveredAt: ago(15),
      pageId: "p-plan",
      pageName: "X 短视频：亮点、制作与发帖",
      card: {
        ref: "r59q3zmttvs",
        verb: "ask",
        holder: "@Tester",
        holderKind: "person",
        holderUserId: "e2e-user",
        text: "视频广告 `43419996`（`pun30`）已花 **$134.51 / $150.00**（89.7%，仅余 **$15.49**），预计 **今日 12-21 10:30–12:30 UTC** 触顶并自动停投。今日也是 X Premium Business `$200/月` 续费日。请拍板触顶后安排：\n\n- 当前赠金有效期至 **12-22 21:12 UTC**\n- 归因改动在 `PR #3793`",
        about: null,
        context: null,
        options: [],
        by: null,
        asker: "antigravity:7",
        otherwise: null,
        delegatedBy: null,
        header: "43419996 即将触顶（余 $15.49）",
        selectionMode: "single",
        allowOther: true,
        richOptions: [
          {
            value: "自动停投等新赠金后起新系列",
            label: "自动停投等新赠金后起新系列",
            description: "跑满 **$150** 自动停投，改用独立 `paid_social` UTM 起新系列验归因",
            recommended: true,
          },
          {
            value: "等新赠金到账后给原系列加预算",
            label: "等新赠金到账后给原系列加预算",
            description: "先让 `43419996` 触顶停投，确认新赠金到账后继续加预算",
          },
        ],
      },
    };
    const freeformAskRequest = {
      channelId: E2E_CHANNEL.id,
      messageId: "norn:rfreeform1:0",
      deliveredAt: ago(40),
      pageId: "p-notes",
      pageName: "Notes",
      card: {
        ref: "rfreeform1",
        verb: "ask",
        holder: "@Tester",
        holderKind: "person",
        holderUserId: "e2e-user",
        text: "今天的英文主帖用 **OpenAI EIM1** 初步报告，请拍板。",
        about: null,
        context: null,
        options: [],
        by: null,
        asker: "grok:12",
        otherwise: null,
        delegatedBy: null,
      },
    };
    await stubOverview(browser, { requests: [richAskRequest, freeformAskRequest] });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByTestId("unified-flow-memory-sidebar").getByTestId("page-overview-row").click();
    const view = browser.getByTestId("pages-overview");
    const cards = view.getByTestId("overview-request");
    await expect(cards).toHaveCount(2);

    const richCard = cards.nth(0);
    await expect(richCard).toContainText("43419996 即将触顶（余 $15.49）");
    // Raw Markdown syntax must be rendered richly, never shown as literal asterisks or backticks.
    await expect(richCard.locator(".app-ask-question code")).toHaveText(["43419996", "pun30", "$200/月"]);
    await expect(richCard.locator(".app-ask-question strong")).toContainText(["$134.51 / $150.00", "$15.49"]);
    await expect(richCard.locator(".app-ask-more li")).toHaveCount(2);
    await expect(richCard.locator(".app-ask-more code")).toHaveText(["PR #3793"]);
    await expect(richCard.locator(".app-ask-question")).not.toContainText("`43419996`");
    await expect(richCard.locator(".app-ask-question")).not.toContainText("**$134.51");
    // Rich options, descriptions with inline markdown, recommendation badge, and Other input all render.
    await expect(richCard.getByRole("radio", { name: /自动停投等新赠金后起新系列/u })).toBeVisible();
    await expect(richCard).toContainText("推荐");
    await expect(richCard.locator("[role='radio'] code")).toContainText(["paid_social", "43419996"]);
    await expect(richCard.getByLabel("Other answer")).toBeVisible();

    // Freeform ask card renders rich Markdown and keeps its textarea collapsed behind Write… until clicked.
    const freeformCard = cards.nth(1);
    await expect(freeformCard.locator(".app-ask-question strong")).toHaveText(["OpenAI EIM1"]);
    await expect(freeformCard.locator("textarea")).toHaveCount(0);
    await freeformCard.getByRole("button", { name: "Write…" }).click();
    await expect(freeformCard.getByLabel("Your answer")).toBeVisible();

    await browser.screenshot({ path: test.info().outputPath("overview-rich-ask-desktop.png") });

    // Answering a rich option settles the card in place and posts the canonical option value.
    await richCard.getByRole("radio", { name: /自动停投等新赠金后起新系列/u }).click();
    await expect.poll(async () => await fixtureRequestBodies(browser, "request-answer")).toEqual([
      { outcome: "answered", text: "自动停投等新赠金后起新系列" },
    ]);
    await expect(view.getByTestId("overview-receipt").first()).toContainText("You answered 自动停投等新赠金后起新系列");
  });
});

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("the phone Flow list leads with the briefing digest, keeps Memory pure, and returns to Flow from Overview", async ({ page: browser }) => {
    await stubOverview(browser);
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    const dock = browser.getByRole("navigation", { name: "Primary" });
    await expect(dock.getByRole("button")).toHaveText(["Flow", "Memory", "Agents", "More"]);

    const flowList = browser.getByTestId("mobile-flow-list");
    const entry = flowList.getByTestId("page-overview-entry");
    const row = flowList.getByTestId("page-overview-row");
    // Directly surfaces the compact 24h briefing digest at the top of Flow.
    await expect(entry.getByRole("heading", { level: 2 })).toHaveText("Last 24 hours");
    await expect(entry.getByRole("button", { name: "Overview", exact: true })).toBeVisible();
    await expect(row.getByTestId("phone-overview-lead")).toHaveText("A lot shipped, but sign-ups are flat.");
    await expect(row.getByTestId("phone-overview-items")).toContainText("Relay");
    await expect(row.getByTestId("phone-overview-items")).toContainText("actives 2→1");
    await expect(row.getByTestId("phone-overview-items")).toContainText("Plan");
    await expect(row.getByTestId("phone-overview-items")).toContainText("Pricing stays monthly.");
    await expect(row.getByTestId("phone-overview-call")).toContainText("Suggested actions");
    await expect(row.getByTestId("phone-overview-call")).toContainText("Pick the launch date");
    await expect(row.getByTestId("phone-overview-meta")).toContainText("2 need you · 1 problem");
    await expect(row.getByTestId("phone-overview-meta")).toContainText("as of ");
    const [rowBox, firstFlow] = await Promise.all([
      row.boundingBox(),
      flowList.locator(".app-channel-chat-row").first().boundingBox(),
    ]);
    expect(rowBox!.y, "above the flow rows").toBeLessThan(firstFlow!.y);
    expect(rowBox!.x + rowBox!.width, "stays inside the phone viewport").toBeLessThanOrEqual(browser.viewportSize()!.width + 1);
    await expect(browser.getByTestId("pages-overview"), "a phone starts from the list").toHaveCount(0);
    await browser.screenshot({ path: test.info().outputPath("overview-phone-flow-list.png") });

    // Memory tab stays a pure knowledge tree without the Overview digest above it.
    await dock.getByRole("button", { name: "Memory" }).tap();
    const memoryList = browser.getByTestId("page-list");
    await expect(memoryList.locator(".app-page-row").first()).toBeVisible();
    await expect(memoryList.getByTestId("page-overview-entry")).toHaveCount(0);
    await browser.screenshot({ path: test.info().outputPath("overview-phone-memory-list.png") });

    // Return to Flow and open full Overview from its digest row.
    await dock.getByRole("button", { name: "Flow" }).tap();
    await expect(row).toBeVisible();
    await row.tap();
    const view = browser.getByTestId("pages-overview");
    await expect(view).toBeVisible();
    // Wait for the forward push transition to land, then confirm Phone Overview stayed hosted under Flow (dock slot 0) so returning never flashes Memory.
    await expect(browser.locator("[data-list-transition]")).toHaveCount(0);
    await expect(browser.locator(".app-mobile-bar-title")).toHaveText("Overview");
    await expect(view.getByTestId("overview-left")).toHaveText("3to handle");
    expect(await browser.locator(".app-mobile-dock-track").evaluate((el) =>
      (el as HTMLElement).style.getPropertyValue("--app-mobile-dock-slot").trim())).toBe("0");
    await expect(view.getByRole("button", { name: /3\s*to handle/u })).toBeVisible();
    // One column: what changed is told first, and what waits comes under it.
    const [todo, changed] = await Promise.all([view.getByTestId("overview-todo").boundingBox(),
      view.getByTestId("overview-briefings").boundingBox()]);
    expect(todo!.y).toBeGreaterThan(changed!.y + changed!.height - 1);
    expect(Math.abs(changed!.x - todo!.x)).toBeLessThanOrEqual(1);
    await expect(view.getByTestId("overview-briefing-lead").first()).toHaveText("A lot shipped, but sign-ups are flat.");
    await browser.screenshot({ path: test.info().outputPath("overview-phone.png") });

    // What waits opens as a screen over the Overview, and Back returns to the Overview where it stood.
    await view.getByTestId("overview-request").getByRole("button", { name: "Publish the changelog today?" }).tap();
    const beside = browser.getByTestId("page-conversation");
    await expect(beside).toBeVisible();
    await expect(view).toBeHidden();
    await browser.getByRole("button", { name: "Back to Overview" }).tap();
    await expect(beside).toHaveCount(0);
    await expect(view).toBeVisible();
    await expect(view.getByTestId("overview-left")).toHaveText("3to handle");

    // A page opened from the Overview goes back to the Overview, not to the list.
    await view.getByTestId("overview-briefing-page").first().tap();
    await expect(browser.locator(".app-mobile-bar-title")).toHaveText("Relay");
    await browser.getByRole("button", { name: "Back to Overview" }).tap();
    await expect(view).toBeVisible();
    await expect(browser.locator(".app-mobile-bar-title")).toHaveText("Overview");

    await browser.getByRole("button", { name: "Back to flow" }).tap();
    await expect(view).toHaveCount(0);
    await expect(row).toBeVisible();
  });

  test("without a written briefing, the phone Flow list surfaces concrete problems and waiting requests without duplicating channel waits", async ({ page: browser }) => {
    await stubOverview(browser, { briefing: { state: "none" } });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    const row = browser.getByTestId("mobile-flow-list").getByTestId("page-overview-row");
    await expect(row.getByTestId("phone-overview-signals")).toContainText("Import fails on files over 10 MB");
    await expect(row.getByTestId("phone-overview-signals")).toContainText("Publish the changelog today?");
    await expect(row.getByTestId("phone-overview-signals")).not.toContainText("Which headline ships?");
    await expect(row.getByTestId("phone-overview-meta")).toContainText("2 changed · 2 need you · 1 problem");
    await browser.screenshot({ path: test.info().outputPath("overview-phone-fallback.png") });
  });

  test("Overview briefing skeleton reuses the lead box and left-accented article layout aligned with the rendered briefing", async ({ page: browser }) => {
    await stubOverview(browser, { briefing: { state: "writing", pages: [{ pageId: "p-relay", title: "Relay" }] } });
    await browser.goto("/app/personal-sspaceperso/pages?page=overview", { waitUntil: "domcontentloaded" });
    const panel = browser.locator('[data-testid="overview-briefing-panel"][data-window="day"]');
    const status = panel.getByRole("status", { name: "Writing the briefing of the last 24 hours" });
    await expect(status).toBeVisible();
    await expect(status.locator("article")).toHaveCount(3);
    const [panelBox, statusBox] = await Promise.all([panel.boundingBox(), status.boundingBox()]);
    expect(Math.abs(panelBox!.x - statusBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(panelBox!.width - statusBox!.width)).toBeLessThanOrEqual(1);
  });

  test("phone opens the reusable Memory Dream Flow directly from the Memory header and exposes Dream now in the Flow top bar", async ({ page: browser }) => {
    const dreamChannel = {
      ...E2E_CHANNEL,
      id: "channel-memory-dream",
      name: "Memory Dream",
      metadata: { createdBy: "space-dream", spaceDreamScope: "open" },
    };
    await stubOverview(browser, { channels: [E2E_CHANNEL, waiting, dreamChannel] });
    await fixtureJson(browser, "space-dream-run", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/dream\/run$/u, {
      state: "running",
      channelId: dreamChannel.id,
      channelExists: true,
      activeAgentCount: 1,
      dream: {
        dreamId: "dream-phone-2",
        scope: "open",
        state: "running",
        triggerKind: "manual",
        treeHash: "h1",
        pageCount: PAGES.length,
        metrics: { pageCount: PAGES.length, totalChars: 12000, bloatedPages: 0, emptyOrphanPages: 1, untitledPages: 0, duplicateTitleClusters: 0, stalePages: 0, missingSummaryPages: 0, spentOneShotPrograms: 0 },
        report: null,
        proposalStates: {},
        errorText: null,
        startedAt: ago(0),
        completedAt: null,
        updatedAt: ago(0),
      },
      earlier: null,
    }, { method: "POST" });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    const dock = browser.getByRole("navigation", { name: "Primary" });
    await dock.getByRole("button", { name: "Memory" }).tap();
    const memoryList = browser.getByTestId("page-list");
    const dreamEntry = memoryList.getByTestId("memory-dream-entry");
    await expect(dreamEntry).toBeVisible();
    await dreamEntry.tap();

    // Opens the Space's reusable Memory Dream Flow directly instead of a custom static card board.
    await expect(browser.locator("[data-list-transition]")).toHaveCount(0);
    await expect(browser.locator(".app-mobile-channel-detail-bar .app-mobile-bar-title")).toHaveText("Memory Dream");
    await expect(browser.getByTestId("overview-dream")).toHaveCount(0);
    const runBtn = browser.getByTestId("dream-flow-run-button");
    await expect(runBtn).toBeVisible();
    await expect(runBtn).toHaveAccessibleName("Run Memory Dream now");
    await expect(runBtn.locator("svg.lucide-moon-star")).toHaveCount(1);
    await expect(runBtn.locator("svg.lucide-sparkles")).toHaveCount(0);

    const rulesBtn = browser.getByTestId("dream-flow-rules-button");
    await expect(rulesBtn).toBeVisible();
    await expect(rulesBtn).toHaveAccessibleName("Memory Dream rules");

    const topbarGeometry = await browser.evaluate(() => {
      const bar = document.querySelector<HTMLElement>(".app-mobile-channel-detail-bar");
      const sign = bar?.querySelector<HTMLElement>(".app-mobile-back-sign");
      const measure = (testId: string) => {
        const btn = bar?.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
        if (!bar || !sign || !btn) return null;
        const btnRect = btn.getBoundingClientRect();
        const signRect = sign.getBoundingClientRect();
        const style = getComputedStyle(btn);
        const childOverflows = Array.from(btn.querySelectorAll<Element>("*")).some((child) => {
          const r = child.getBoundingClientRect();
          return r.left < btnRect.left - 0.5 || r.right > btnRect.right + 0.5 || r.top < btnRect.top - 0.5 || r.bottom > btnRect.bottom + 0.5;
        });
        const siblings = Array.from(btn.parentElement?.children ?? []).filter(
          (el): el is HTMLElement => el instanceof HTMLElement && el !== btn && el.checkVisibility(),
        );
        const overlapsSibling = siblings.some((el) => {
          const r = el.getBoundingClientRect();
          return Math.min(btnRect.right, r.right) - Math.max(btnRect.left, r.left) > 0.5;
        });
        return {
          scrollWidth: btn.scrollWidth,
          clientWidth: btn.clientWidth,
          width: Math.round(btnRect.width),
          height: Math.round(btnRect.height),
          childOverflows,
          overlapsSign: btnRect.left < signRect.right - 0.5,
          overlapsSibling,
          boxShadow: style.boxShadow,
          backgroundColor: style.backgroundColor,
        };
      };
      return {
        run: measure("dream-flow-run-button"),
        rules: measure("dream-flow-rules-button"),
      };
    });
    for (const [name, geometry] of [["run", topbarGeometry.run], ["rules", topbarGeometry.rules]] as const) {
      expect(geometry, `mobile Dream ${name} button geometry`).not.toBeNull();
      expect(geometry!.scrollWidth, `mobile Dream ${name} button content does not overflow horizontally`).toBeLessThanOrEqual(geometry!.clientWidth + 1);
      expect(geometry!.childOverflows, `mobile Dream ${name} button children stay inside its bounds`).toBe(false);
      expect(geometry!.overlapsSign, `mobile Dream ${name} button does not overlap the wood back sign`).toBe(false);
      expect(geometry!.overlapsSibling, `mobile Dream ${name} button does not overlap sibling topbar glyphs`).toBe(false);
      expect(geometry!.width).toBe(40);
      expect(geometry!.height).toBe(40);
      expect(geometry!.boxShadow).toBe("none");
      expect(geometry!.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    }

    await runBtn.tap();
    await expect.poll(async () => (await fixtureRequestBodies(browser, "space-dream-run")).length).toBe(1);
  });
});

const DREAM_CHANNEL = {
  ...E2E_CHANNEL,
  id: "channel-memory-dream",
  name: "Memory Dream",
  metadata: { createdBy: "space-dream", spaceDreamScope: "open" },
};

test.describe("Memory Dream on desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("desktop opens the reusable Memory Dream Flow from the Memory sidebar header, triggers Dream now in the Flow header, and keeps Overview free of the buried dream block", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await stubOverview(browser, { channels: [E2E_CHANNEL, waiting, DREAM_CHANNEL] });
    await fixtureJson(browser, "space-dream-run", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/dream\/run$/u, {
      state: "running",
      channelId: DREAM_CHANNEL.id,
    channelExists: true,
    activeAgentCount: 1,
    dream: {
      dreamId: "dream-desktop-2",
      scope: "open",
      state: "running",
      triggerKind: "manual",
      treeHash: "h-desktop",
      pageCount: PAGES.length,
      metrics: { pageCount: PAGES.length, totalChars: 24000, bloatedPages: 1, emptyOrphanPages: 1, untitledPages: 0, duplicateTitleClusters: 0, stalePages: 0, missingSummaryPages: 0, spentOneShotPrograms: 0 },
      report: null,
      proposalStates: {},
      errorText: null,
      startedAt: ago(0),
      completedAt: null,
      updatedAt: ago(0),
    },
    earlier: null,
  }, { method: "POST" });

  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  const sidebar = browser.getByTestId("unified-flow-memory-sidebar");
  const dreamEntry = sidebar.getByTestId("memory-section-header").getByTestId("memory-dream-entry");
  await expect(dreamEntry).toBeVisible();

  // Clicking Dream opens the reusable Memory Dream Flow directly without any bespoke static card wall.
  await dreamEntry.click();
  await expect(dreamEntry).toHaveAttribute("data-active", "true");
  await expect(browser.getByTestId("overview-dream")).toHaveCount(0);

  const runBtn = browser.getByTestId("dream-flow-run-button");
  await expect(runBtn).toBeVisible();
  await expect(runBtn.locator("svg.lucide-moon-star")).toHaveCount(1);
  await expect(runBtn.locator("svg.lucide-sparkles")).toHaveCount(0);
  await expect(dreamEntry.locator("svg.lucide-moon-star")).toHaveCount(1);

  const rulesBtn = browser.getByTestId("dream-flow-rules-button");
  await expect(rulesBtn).toBeVisible();

  const runBox = await runBtn.boundingBox();
  expect(runBox!.y, "Dream now button sits inside the Flow header bar").toBeLessThan(120);

  const readHeaderButtonStyle = async (testId: string) =>
    browser.evaluate((id) => {
      const btn = document.querySelector<HTMLElement>(`.app-panel-header [data-testid="${id}"]`);
      if (!btn) return null;
      const rect = btn.getBoundingClientRect();
      const style = getComputedStyle(btn);
      const siblings = Array.from(btn.parentElement?.children ?? []).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && el !== btn && el.checkVisibility(),
      );
      const overlapsSibling = siblings.some((el) => {
        const r = el.getBoundingClientRect();
        return Math.min(rect.right, r.right) - Math.max(rect.left, r.left) > 0.5;
      });
      return {
        height: Math.round(rect.height),
        backgroundColor: style.backgroundColor,
        boxShadow: style.boxShadow,
        backdropFilter: style.backdropFilter,
        borderTopWidth: style.borderTopWidth,
        borderRadius: style.borderRadius,
        transform: style.transform,
        overlapsSibling,
      };
    }, testId);

  for (const testId of ["dream-flow-run-button", "dream-flow-rules-button"] as const) {
    const rest = await readHeaderButtonStyle(testId);
    expect(rest, `${testId} sits inside .app-panel-header`).not.toBeNull();
    expect(rest!.height, `${testId} matches 32px flat header controls`).toBe(32);
    expect(rest!.backgroundColor, `${testId} rests transparent on warm paper`).toBe("rgba(0, 0, 0, 0)");
    expect(rest!.boxShadow, `${testId} has no raised glass shadow`).toBe("none");
    expect(rest!.backdropFilter, `${testId} has no glass backdrop blur`).toBe("none");
    expect(rest!.borderTopWidth, `${testId} has no border chrome`).toBe("0px");
    expect(Number.parseFloat(rest!.borderRadius), `${testId} uses rounded-md rather than capsule 999px`).toBeLessThanOrEqual(8);
    expect(rest!.overlapsSibling, `${testId} does not overlap sibling header controls`).toBe(false);

    await browser.getByTestId(testId).hover();
    await expect.poll(async () => (await readHeaderButtonStyle(testId))?.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    const hovered = await readHeaderButtonStyle(testId);
    expect(hovered!.boxShadow, `${testId} hover stays shadowless`).toBe("none");
    expect(hovered!.backdropFilter, `${testId} hover stays blur-free`).toBe("none");
    expect(hovered!.transform, `${testId} hover does not lift vertically`).toBe("none");
  }

  await runBtn.click();
  await expect.poll(async () => (await fixtureRequestBodies(browser, "space-dream-run")).length).toBe(1);

  // Opening Overview confirms Memory Dream is no longer buried at the bottom of Overview briefings.
  await sidebar.getByTestId("page-overview-row").click();
  await expect(browser.getByTestId("pages-overview")).toBeVisible();
  await expect(browser.getByTestId("overview-dream")).toHaveCount(0);
  });

  test("Memory Dream Rules popover uses flat PaperPopover paper style with zero glass blur, zero shadows, and an in-flow page picker", async ({ page: browser }) => {
    await stubOverview(browser, { channels: [E2E_CHANNEL, waiting, DREAM_CHANNEL] });

    const baseDreamResponse = {
      state: "idle",
      channelId: DREAM_CHANNEL.id,
    channelExists: true,
    activeAgentCount: 0,
    dream: null,
    earlier: null,
    baselinePrompt: "# Official Baseline\nKeep open pages clean; never touch restricted pages.",
    rulesPageId: null as string | null,
    rulesPageTitle: null as string | null,
    canManageRules: true,
  };

  await fixtureJson(browser, "space-dream-get", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/dream$/u, baseDreamResponse, {
    method: "GET",
  });
  await fixtureJson(browser, "space-dream-rules-put", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/overview\/dream\/rules$/u, {
    ...baseDreamResponse,
    rulesPageId: "p-notes",
    rulesPageTitle: "Notes",
  }, {
    method: "PUT",
  });

  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  const sidebar = browser.getByTestId("unified-flow-memory-sidebar");
  await sidebar.getByTestId("memory-section-header").getByTestId("memory-dream-entry").click();

  const rulesBtn = browser.getByTestId("dream-flow-rules-button");
  await expect(rulesBtn).toBeVisible();
  const rulesBtnStyles = await rulesBtn.evaluate((el) => {
    const s = getComputedStyle(el);
    return { boxShadow: s.boxShadow, borderTopWidth: s.borderTopWidth };
  });
  expect(rulesBtnStyles.boxShadow).toBe("none");
  expect(rulesBtnStyles.borderTopWidth).toBe("0px");

  await rulesBtn.click();
  const popover = browser.getByTestId("dream-rules-popover");
  await expect(popover).toBeVisible();
  await expect(popover.getByTestId("dream-rules-create-page")).toBeVisible();

  // Verify pure flat paper style: PaperPopover shell, no backdrop-filter, no shadows, no borders, no native select.
  const popoverAudit = await popover.evaluate((root) => {
    const rootStyle = getComputedStyle(root);
    const baseline = root.querySelector<HTMLElement>('[data-testid="dream-baseline-section"]');
    const custom = root.querySelector<HTMLElement>('[data-testid="dream-custom-rules-section"]');
    const createBtn = root.querySelector<HTMLElement>('[data-testid="dream-rules-create-page"]');
    return {
      material: root.getAttribute("data-material"),
      rootShadow: rootStyle.boxShadow,
      rootBackdrop: rootStyle.backdropFilter,
      rootBorder: rootStyle.borderTopWidth,
      sectionCount: root.querySelectorAll("section").length,
      nativeSelectCount: root.querySelectorAll("select").length,
      baselineShadow: baseline ? getComputedStyle(baseline).boxShadow : null,
      customShadow: custom ? getComputedStyle(custom).boxShadow : null,
      createBtnShadow: createBtn ? getComputedStyle(createBtn).boxShadow : null,
    };
  });
  const isZeroShadow = (value: string | null) =>
    value === "none" || /^(?:rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?:, )?)+$/u.test(value ?? "");
  expect(popoverAudit.material, "outer surface must be PaperPopover").toBe("paper-popover");
  expect(isZeroShadow(popoverAudit.rootShadow), `PaperPopover has zero drop shadow (got: ${popoverAudit.rootShadow})`).toBe(true);
  expect(popoverAudit.rootBackdrop, "PaperPopover has zero backdrop-filter blur").toBe("none");
  expect(popoverAudit.rootBorder, "PaperPopover has zero border").toBe("0px");
  expect(popoverAudit.sectionCount, "no nested <section> glass cards").toBe(0);
  expect(popoverAudit.nativeSelectCount, "no native <select> dropdown").toBe(0);
  expect(isZeroShadow(popoverAudit.baselineShadow), "baseline section stays flat without drop shadow").toBe(true);
  expect(isZeroShadow(popoverAudit.customShadow), "custom rules section stays flat without drop shadow").toBe(true);
  expect(isZeroShadow(popoverAudit.createBtnShadow), "primary paper button is flat without shadow").toBe(true);

  // Expand read-only baseline preview and ensure it stays shadowless.
  await popover.getByTestId("dream-baseline-toggle").click();
  const preview = popover.getByTestId("dream-baseline-preview");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("Official Baseline");
  await expect(preview).toHaveCSS("box-shadow", "none");

  // Expand the in-flow open-page picker and link an existing page.
  await popover.getByTestId("dream-rules-pick-page-toggle").click();
  const picker = popover.getByTestId("dream-rules-page-picker");
  await expect(picker).toBeVisible();
  await picker.getByTestId("dream-rules-page-option-p-notes").click();

  await expect.poll(async () => (await fixtureRequestBodies(browser, "space-dream-rules-put")).length).toBe(1);
  await expect(popover.getByTestId("dream-rules-open-page")).toBeVisible();
  await expect(popover.getByTestId("dream-rules-unlink")).toBeVisible();
  });
});
