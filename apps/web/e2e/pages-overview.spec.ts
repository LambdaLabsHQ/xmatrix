import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_SPACE, installWorkspaceStubs } from "./workspace-fixtures";

/**
 * The Overview (docs/design/pages-overview.md): the Pages area's first entry and, on a desktop, where it
 * lands. It lists the pages that changed in the week, the newest first; what waits on the reader is
 * answered where it stands, a problem is checked off, and leaving records how far the reader has seen.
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
      bodyPreview: "Which headline ships?", sentAt: ago(30) } } };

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
const REQUEST = { channelId: E2E_CHANNEL.id, messageId: "norn:r1abcdef:1", deliveredAt: ago(120), pageId: "p-plan", pageName: "Plan",
  card: { ref: "r1abcdef", verb: "choose", holder: "@Tester", holderUserId: "e2e-user", text: "Publish the changelog today?",
    about: null, context: null, options: ["Hold", "PublishNow"], by: null, asker: "claude:1", otherwise: null, delegatedBy: null } };

/** A question left unanswered for weeks, with no deadline: it is still open, and listed after what is new. */
const OLD_REQUEST = { ...REQUEST, messageId: "norn:r0oldold:1", deliveredAt: ago(60 * 24 * 16),
  card: { ...REQUEST.card, ref: "r0oldold", verb: "confirm", text: "Merge the font change as in the picture above?", options: [] } };

async function stubOverview(browser: Page, options: { overview?: unknown; requests?: unknown[] } = {}) {
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, waiting] });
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
}

/** A desktop's Pages area with things to handle: it lands on the Overview. */
async function openDesktopPages(browser: Page) {
  await browser.setViewportSize({ width: 1440, height: 900 });
  await stubOverview(browser);
  await browser.goto("/app", { waitUntil: "domcontentloaded" });
  await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
}

test.describe("on a desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("the Pages area lands on the Overview, where what waits is answered and a problem checked off", async ({ page: browser }) => {
    await openDesktopPages(browser);

    // Its row leads the list, where Recent changes stood: taller than a page's row, not a card, counting what is left.
    const tree = browser.getByTestId("page-tree");
    const row = tree.getByTestId("page-overview-row");
    await expect(row).toContainText("Overview");
    await expect(tree.getByTestId("page-overview-left")).toHaveText("3");
    await expect(row, "what changed leads: it is what the Overview is for").toContainText("2 changed · 2 need you · 1 problem");
    await expect(tree).not.toContainText("Recent changes");
    const [rowBox, pageBox] = await Promise.all([row.boundingBox(), tree.locator(".app-page-row").first().boundingBox()]);
    expect(rowBox!.height).toBeGreaterThanOrEqual(84);
    expect(rowBox!.height).toBeGreaterThan(pageBox!.height + 20);
    expect(rowBox!.width, "it runs the list's width like any row").toBeCloseTo(pageBox!.width, 0);
    await expect(row).toHaveCSS("border-radius", "0px");

    // The view is a board, not a page: no title line, no editor; what changed in the wide column, what waits beside it.
    const view = browser.getByTestId("pages-overview");
    await expect(view).toBeVisible();
    await expect(browser.getByTestId("page-editor")).toHaveCount(0);
    await expect(view.getByTestId("overview-left")).toHaveText("3to handle");
    const [todo, changed] = await Promise.all([view.getByTestId("overview-todo").boundingBox(),
      view.getByTestId("overview-changed").boundingBox()]);
    expect(todo!.x, "what waits stands beside what changed, which leads").toBeGreaterThan(changed!.x + changed!.width - 1);
    expect(changed!.width, "what changed has the wider column").toBeGreaterThan(todo!.width);
    expect(Math.abs(changed!.y - todo!.y), "the two columns start level").toBeLessThanOrEqual(1);
    await expect(view.getByTestId("overview-request")).toContainText("Publish the changelog today?");
    await expect(view.getByTestId("overview-wait")).toContainText("Which headline ships?");
    await expect(view.getByTestId("overview-problem")).toContainText("Import fails on files over 10 MB");
    // What changed: every page whose head moved within the week, the newest first, under the day it changed.
    // A page says what its change resulted in where the Hub kept that, and otherwise how it stands, in its own line.
    const changes = view.getByTestId("overview-change");
    await expect(changes).toHaveText([/Relay.*Search is on beta/u, /Plan.*Pricing stays monthly/u, /Notes.*Notes stands/u]);
    await expect(view.getByTestId("overview-changed")).toContainText("Changed3");
    await expect(view.getByTestId("overview-changed")).toContainText("2 since you last looked");
    await expect(changes.nth(0)).toHaveAttribute("data-fresh", "true");
    await expect(changes.nth(2), "it changed before they last looked").not.toHaveAttribute("data-fresh", "true");
    const days = view.getByTestId("overview-day");
    expect(await days.count(), "the list is one list, with the day each stretch is from").toBeGreaterThanOrEqual(2);
    await expect(days.first()).toHaveText(/^(Today|Yesterday)$/u);
    await expect(days.last()).toHaveText(/day, \w+ \d+$/u);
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
    await expect(changes).toHaveCount(3);
    await expect(changes.nth(0)).toHaveAttribute("data-fresh", "true");

    // A changed page opens at the section its result is in. Leaving says nothing again: nothing newer was shown.
    await changes.first().click();
    await expect(browser).toHaveURL(/page=p-relay/u);
    await expect(view).toHaveCount(0);
    expect(await fixtureRequestBodies(browser, "overview-seen")).toHaveLength(1);
  });

  test("leaving the Overview records how far its reader has seen", async ({ page: browser }) => {
    await openDesktopPages(browser);
    await expect(browser.getByTestId("pages-overview").getByTestId("overview-change")).toHaveCount(3);
    expect(await fixtureRequestBodies(browser, "overview-seen")).toHaveLength(0);
    await browser.getByTestId("page-tree").locator(".app-page-row-title").first().click();
    await expect.poll(async () => await fixtureRequestBodies(browser, "overview-seen")).toEqual([{ through: THROUGH }]);
  });

  test("with nothing changed and nothing left, the row shows a check and the board says so", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
    await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u,
      { pages: [page("p-relay", "Relay", "A", { at: ago(60 * 24 * 9) })] });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
    const row = browser.getByTestId("page-tree").getByTestId("page-overview-row");
    await expect(row).toContainText("All caught up");
    await expect(browser.getByTestId("page-tree").getByTestId("page-overview-left")).toHaveCount(0);
    await expect(browser.getByTestId("page-tree")).toContainText("Up to date");
    const view = browser.getByTestId("pages-overview");
    await expect(view.getByTestId("overview-clear")).toContainText("Nothing left to handle.");
    await expect(view.getByTestId("overview-strip")).toContainText("All caught up");
    await expect(view.getByTestId("overview-changed")).toContainText("No page changed this week.");
    // A page is still one click away, and the Overview's row gives the selection back.
    await browser.getByTestId("page-tree").locator(".app-page-row-title").first().click();
    await expect(browser).toHaveURL(/page=p-relay/u);
    await expect(row).not.toHaveClass(/app-page-row-selected/u);
    await row.click();
    await expect(browser).toHaveURL(/page=overview/u);
    await expect(view).toBeVisible();
  });
});

test.describe("what waits, opened", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("a row says where and when it was asked, opens its conversation beside the list, and closing it comes back", async ({ page: browser }) => {
    await browser.setViewportSize({ width: 1440, height: 900 });
    await stubOverview(browser, { requests: [OLD_REQUEST, REQUEST] });
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByRole("button", { name: "Pages", exact: true }).first().click();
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
    await view.getByTestId("overview-change").first().click();
    await expect(browser).toHaveURL(/page=p-relay/u);
    await expect(view).toHaveCount(0);
    await browser.goBack();
    await expect(browser).toHaveURL(/page=overview/u);
    await expect(view).toBeVisible();
  });
});

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("the Overview's row leads the Pages list and opens as a pushed screen", async ({ page: browser }) => {
    await stubOverview(browser);
    await browser.goto("/app", { waitUntil: "domcontentloaded" });
    await browser.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Pages" }).tap();
    const list = browser.getByTestId("page-list");
    const row = list.getByTestId("page-overview-row");
    await expect(row).toContainText("2 need you · 1 problem");
    await expect(list.getByTestId("page-overview-left")).toHaveText("3");
    const [rowBox, firstPage] = await Promise.all([row.boundingBox(), list.locator(".app-page-row").first().boundingBox()]);
    expect(rowBox!.y, "above the pages").toBeLessThan(firstPage!.y);
    expect(rowBox!.height).toBeGreaterThanOrEqual(84);
    await expect(browser.getByTestId("pages-overview"), "a phone starts from the list").toHaveCount(0);

    await row.tap();
    const view = browser.getByTestId("pages-overview");
    await expect(view).toBeVisible();
    await expect(browser.locator(".app-mobile-bar-title")).toHaveText("Overview");
    await expect(view.getByTestId("overview-left")).toHaveText("3to handle");
    // One column: what changed comes under what waits.
    const [todo, changed] = await Promise.all([view.getByTestId("overview-todo").boundingBox(),
      view.getByTestId("overview-changed").boundingBox()]);
    expect(changed!.y).toBeGreaterThan(todo!.y + todo!.height - 1);
    expect(Math.abs(changed!.x - todo!.x)).toBeLessThanOrEqual(1);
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
    await view.getByTestId("overview-change").first().tap();
    await expect(browser.locator(".app-mobile-bar-title")).toHaveText("Relay");
    await browser.getByRole("button", { name: "Back to Overview" }).tap();
    await expect(view).toBeVisible();
    await expect(browser.locator(".app-mobile-bar-title")).toHaveText("Overview");

    await browser.getByRole("button", { name: "Back to pages" }).tap();
    await expect(view).toHaveCount(0);
    await expect(row).toBeVisible();
  });
});
