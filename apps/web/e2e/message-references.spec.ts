import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_SPACE, E2E_USER_SENDER, installWorkspaceStubs } from "./workspace-fixtures";
import { expectDraft } from "./composer-draft";
import { stubChannelBlockYjs } from "./channel-block-yjs-fixture";

test.use(E2E_DESKTOP_CONTEXT);

const NOW = "2026-10-03T12:00:00.000Z";
const RELEASE = { ...E2E_CHANNEL, id: "5f0c2d4e-8a1b-4c3d-9e2f-1a2b3c4d5e6f", name: "release-train",
  topic: "Where trains ship" };
const CJK_CHANNEL = { ...E2E_CHANNEL, id: "2493668a-86ef-5d07-6422-a5ecd9cbc2b3", name: "xmatrix 频道输入文字丢失排查",
  topic: "Live input diagnostics" };
const PAGE_ID = "0b7c2a1e-4f3d-4c2b-9a8e-1d2c3b4a5f6e";
const RELAY = { pageId: PAGE_ID, parentPageId: null, title: "Relay", position: "V", accessMode: "open",
  headRevision: 6, agentSuggestOnly: false, canEdit: true, updatedAt: NOW };
const BODY = "# Relay\n\n## Status\n\nIn progress\n\n## Notes\n\n**none**\n";

type Page = Parameters<Parameters<typeof test>[2]>[0]["page"];

async function stubReferences(browser: Page, messages: unknown[] = []) {
  await installWorkspaceStubs(browser, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, RELEASE, CJK_CHANNEL] });
  await fixtureJson(browser, "general-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages, hasMore: false });
  await fixtureJson(browser, "conversation-links", /\/api\/xmatrix\/spaces\/[^/]+\/page-links\?conversationId=/u,
    { links: [] });
  await fixtureJson(browser, "page-tree", /\/api\/xmatrix\/spaces\/[^/]+\/pages(?:\?.*)?$/u, { pages: [RELAY] });
  await fixtureJson(browser, "page-comments", /\/api\/xmatrix\/spaces\/[^/]+\/pages\/[^/]+\/comments(?:\?.*)?$/u,
    { comments: [] }, { method: "GET" });
  await fixtureJson(browser, "page-doc", new RegExp(`/api/xmatrix/spaces/[^/]+/pages/${PAGE_ID}$`, "u"), {
    page: { ...RELAY, body: BODY, mounts: [], revisionInfo: { revision: 6, kind: "edit", authors: [],
      conversationIds: [], basedOnRevision: 5, createdAt: NOW } },
  });
}

test("# and [[ pick channels, pages and sections as live chips, and the message carries their ids", async ({ page: browser }) => {
  await stubReferences(browser);
  const { flushedBodies, flushPayloads } = await stubChannelBlockYjs(browser, {
    channelId: E2E_CHANNEL.id, blockId: "", initialBody: "", history: [], now: NOW,
  });
  await fixtureJson(browser, "send", "**/api/xmatrix/channels/channel-general/messages",
    { message: { id: "sent-id" } }, { method: "POST" });
  await fixtureJson(browser, "unexpected-patch", "**/api/xmatrix/channels/channel-general/messages/*",
    {}, { method: "PATCH" });
  await browser.goto("/app/personal-sspaceperso/channels/channel-general", { waitUntil: "domcontentloaded" });
  const draft = browser.getByTestId("document-tail-slot").locator("[data-live-block-editor]");
  const suggestions = browser.getByTestId("composer-reference-suggestions");

  await draft.fill("ship in #rel");
  await expect(suggestions.getByRole("option", { name: /release-train/u })).toBeVisible();
  await expect(suggestions).toContainText("Where trains ship");
  await draft.press("Enter");
  // The first append refreshes an empty history. It must leave the focused
  // editor owning the new row even while that refresh returns an empty list.
  await expect(draft).toHaveAttribute("data-live-block-id", /^appended-/u);
  await expect(draft).toBeFocused();
  const appendedId = await draft.getAttribute("data-live-block-id");
  expect(flushedBodies).toEqual([`ship in channel:${RELEASE.id}`]);
  await Promise.all([
    expectDraft(draft, `ship in channel:${RELEASE.id} `),
    expect(draft.getByTestId("channel-reference-chip")).toHaveText("release-train"),
  ]);

  await draft.pressSequentially("per [[Rel");
  await expect(suggestions.getByRole("option", { name: /Relay/u })).toBeVisible();
  await draft.press("Enter");
  await Promise.all([
    expectDraft(draft, `ship in channel:${RELEASE.id} per page:${PAGE_ID} `),
    expect(draft.getByTestId("page-reference-chip")).toHaveText("Relay"),
  ]);

  // A Chinese input method types 【【; # inside it lists the page's sections.
  await draft.pressSequentially("和【【Relay#sta");
  await expect(suggestions).toContainText("Sections");
  await expect(suggestions.getByRole("option", { name: /Status/u })).toBeVisible();
  await draft.press("Enter");
  await Promise.all([
    expectDraft(draft, `ship in channel:${RELEASE.id} per page:${PAGE_ID} 和page:${PAGE_ID}#status `),
    expect(draft.getByTestId("page-reference-chip").nth(1)).toHaveText("Relay › Status"),
    expect(draft.locator(".page-reference-source:visible")).toHaveCount(0),
  ]);

  // A pull request number stays text.
  await draft.pressSequentially("#3484");
  await expect(suggestions).toHaveCount(0);

  await draft.press("ControlOrMeta+Enter");
  await expect.poll(() => flushedBodies.at(-1)).toBe(`ship in channel:${RELEASE.id} per page:${PAGE_ID} 和page:${PAGE_ID}#status #3484`);
  expect(flushPayloads.filter(payload => payload.mode === "append")).toHaveLength(1);
  expect(flushPayloads.slice(1).every(payload => payload.blockId === appendedId)).toBe(true);
  expect(await fixtureRequestBodies(browser, "send")).toHaveLength(0);
  expect(await fixtureRequestBodies(browser, "unexpected-patch")).toHaveLength(0);
});

test("picking #channel inside an active CRDT edit block renders a chip immediately and flushes canonical channel:<id> without HTTP split-brain", async ({ page: browser }) => {
  const blockId = "m-edit-channel-ref";
  await stubReferences(browser, [{
    messageId: blockId,
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: "注意。",
    entityVersion: 1,
    from: E2E_USER_SENDER,
    sentAt: NOW,
  }]);
  const { flushedBodies } = await stubChannelBlockYjs(browser, {
    channelId: E2E_CHANNEL.id,
    blockId,
    initialBody: "注意。",
    now: NOW,
  });
  await fixtureJson(browser, "edit-ref-patch", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/${blockId}`,
    { message: { messageId: blockId } }, { method: "PATCH" });

  await browser.goto("/app/personal-sspaceperso/channels/channel-general", { waitUntil: "domcontentloaded" });
  const row = browser.locator(`[id="message:${blockId}"]`);
  await row.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  const editor = row.locator('[data-live-block-editor="edit"]');
  await expect(editor).toBeVisible();
  await expect(editor).toHaveAttribute("data-live-block-crdt", "active");

  await browser.keyboard.press("End");
  await browser.keyboard.type("#xm");
  const suggestions = browser.getByTestId("composer-reference-suggestions");
  await expect(suggestions.getByRole("option", { name: /xmatrix 频道输入文字丢失排查/u })).toBeVisible();
  await browser.keyboard.press("Enter");

  await expect(editor.getByTestId("channel-reference-chip")).toHaveText(CJK_CHANNEL.name);
  await expect(editor.locator(".page-reference-source:visible")).toHaveCount(0);
  await expect.poll(() => editor.innerText()).not.toContain(`channel:${CJK_CHANNEL.id}`);

  await browser.keyboard.type("中的问题");
  await browser.keyboard.press("ControlOrMeta+Enter");

  await expect.poll(() => flushedBodies.length).toBeGreaterThanOrEqual(1);
  expect(flushedBodies.at(-1)).toBe(`注意。channel:${CJK_CHANNEL.id} 中的问题`);
  expect(await fixtureRequestBodies(browser, "edit-ref-patch")).toHaveLength(0);
  await expect(row.getByTestId("channel-reference-chip")).toHaveText(CJK_CHANNEL.name);
});

test("channel: and page: references render as chips that open their targets", async ({ page: browser }) => {
  await stubReferences(browser, [{
    messageId: "m-refs", channelId: E2E_CHANNEL.id, sequence: 1,
    body: `Moved to channel:${RELEASE.id}, see page:${PAGE_ID}#notes; ` +
      "old thread channel:9a9a9a9a-9a9a-4a9a-8a9a-9a9a9a9a9a9a.",
    from: E2E_USER_SENDER, sentAt: NOW,
  }]);
  await browser.goto("/app/personal-sspaceperso/channels/channel-general", { waitUntil: "domcontentloaded" });

  const channels = browser.getByTestId("channel-reference-chip");
  await expect(channels).toHaveCount(2);
  await expect(channels.nth(0)).toContainText("release-train");
  // A channel the reader cannot see names nothing about it.
  await expect(channels.nth(1)).toHaveText("private channel");
  await expect(channels.nth(1)).not.toHaveAttribute("role", "button");

  const section = browser.getByTestId("page-reference-chip");
  await expect(section).toContainText("Relay › Notes");
  await section.hover();
  const pagePreview = browser.getByTestId("page-reference-preview");
  await expect(pagePreview).toContainText("none");
  await expect(pagePreview.locator("strong")).toHaveText("none");
  await pagePreview.hover();
  const previewStyle = await pagePreview.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      material: element.getAttribute("data-material"),
      border: style.borderTopWidth,
      shadow: style.boxShadow,
      backdropFilter: style.backdropFilter,
      radius: style.borderTopLeftRadius,
      background: style.backgroundColor,
    };
  });
  expect(previewStyle.material).toBe("paper-popover");
  expect(previewStyle.border).toBe("0px");
  expect(previewStyle.shadow).toBe("none");
  expect(previewStyle.backdropFilter).toBe("none");
  expect(Number.parseFloat(previewStyle.radius)).toBeGreaterThanOrEqual(6);
  expect(Number.parseFloat(previewStyle.radius)).toBeLessThanOrEqual(10);
  expect(previewStyle.background).not.toBe("rgba(0, 0, 0, 0)");

  await channels.nth(0).hover();
  await expect(browser.getByTestId("channel-reference-preview")).toContainText("Where trains ship");
  await expect(browser.getByTestId("channel-reference-preview")).toHaveAttribute("data-material", "paper-popover");
  await channels.nth(0).click();
  await expect(browser).toHaveURL(/release-train/u);

  await browser.goBack();
  await browser.getByTestId("page-reference-chip").click();
  await expect(browser.getByTestId("pages-view")).toBeVisible();
  await expect(browser).toHaveURL(new RegExp(`/pages\\?page=${PAGE_ID}`, "u"));
});
