import {
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_MSG_FLUSH,
  CHANNEL_BLOCK_YJS_MSG_NOTICE,
  CHANNEL_BLOCK_YJS_MSG_SYNC,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  type ChannelBlockYjsNotice,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { prosemirrorToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from "y-prosemirror";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { encodePageSync } from "../src/lib/pages/page-sync-codec";
import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_SPACE, E2E_USER_SENDER, installWorkspaceStubs } from "./workspace-fixtures";
import { expectDraft } from "./composer-draft";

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
  await fixtureJson(browser, "send", "**/api/xmatrix/channels/channel-general/messages",
    { message: { id: "sent-id" } }, { method: "POST" });
  await browser.goto("/app/personal-sspaceperso/channels/channel-general", { waitUntil: "domcontentloaded" });
  const draft = browser.locator('[data-live-block-editor="insert"]').first();
  const suggestions = browser.getByTestId("composer-reference-suggestions");

  await draft.fill("ship in #rel");
  await expect(suggestions.getByRole("option", { name: /release-train/u })).toBeVisible();
  await expect(suggestions).toContainText("Where trains ship");
  await draft.press("Enter");
  await expectDraft(draft, `ship in channel:${RELEASE.id} `);
  await expect(draft.getByTestId("channel-reference-chip")).toHaveText("release-train");
  await expect(draft.locator(".page-reference-source:visible")).toHaveCount(0);

  await draft.pressSequentially("per [[Rel");
  await expect(suggestions.getByRole("option", { name: /Relay/u })).toBeVisible();
  await draft.press("Enter");
  await expectDraft(draft, `ship in channel:${RELEASE.id} per page:${PAGE_ID} `);
  await expect(draft.getByTestId("page-reference-chip")).toHaveText("Relay");
  await expect(draft.locator(".page-reference-source:visible")).toHaveCount(0);

  // A Chinese input method types 【【; # inside it lists the page's sections.
  await draft.pressSequentially("和【【Relay#sta");
  await expect(suggestions).toContainText("Sections");
  await expect(suggestions.getByRole("option", { name: /Status/u })).toBeVisible();
  await draft.press("Enter");
  await expectDraft(draft, `ship in channel:${RELEASE.id} per page:${PAGE_ID} 和page:${PAGE_ID}#status `);
  await expect(draft.getByTestId("page-reference-chip").nth(1)).toHaveText("Relay › status");
  await expect(draft.locator(".page-reference-source:visible")).toHaveCount(0);

  // A pull request number stays text.
  await draft.pressSequentially("#3484");
  await expect(suggestions).toHaveCount(0);

  await draft.press("ControlOrMeta+Enter");
  await expect.poll(async () => (await fixtureRequestBodies(browser, "send")).length).toBe(1);
  const [sent] = await fixtureRequestBodies(browser, "send") as Array<{ body: string }>;
  expect(sent!.body).toBe(`ship in channel:${RELEASE.id} per page:${PAGE_ID} 和page:${PAGE_ID}#status #3484`);
});

test("picking #channel inside an active CRDT edit block renders a chip immediately and flushes canonical channel:<id> without HTTP split-brain", async ({ page: browser }) => {
  const blockId = "m-edit-channel-ref";
  const serverDoc = new Y.Doc();
  prosemirrorToYXmlFragment(markdownToPageDoc("注意。"), serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT));
  const flushedBodies: string[] = [];

  await browser.routeWebSocket(new RegExp(`/ws/channels/${E2E_CHANNEL.id}/blocks/${blockId}/yjs`, "u"), (socket) => {
    const send = (bytes: Uint8Array) => socket.send(Buffer.from(bytes));
    const noticeEncoder = encoding.createEncoder();
    encoding.writeVarUint(noticeEncoder, CHANNEL_BLOCK_YJS_MSG_NOTICE);
    const sessionNotice: ChannelBlockYjsNotice = {
      type: "session",
      channelId: E2E_CHANNEL.id,
      blockId,
      canEdit: true,
      entityVersion: 1,
      crdtEpoch: "e2e-channel-ref-epoch",
    };
    encoding.writeVarString(noticeEncoder, JSON.stringify(sessionNotice));
    send(encoding.toUint8Array(noticeEncoder));
    send(encodePageSync((enc) => syncProtocol.writeSyncStep1(enc, serverDoc)));

    socket.onMessage((raw) => {
      if (typeof raw === "string") return;
      const bytes = new Uint8Array(raw);
      const dec = decoding.createDecoder(bytes);
      const kind = decoding.readVarUint(dec);
      if (kind === CHANNEL_BLOCK_YJS_MSG_SYNC) {
        const reply = encoding.createEncoder();
        encoding.writeVarUint(reply, CHANNEL_BLOCK_YJS_MSG_SYNC);
        syncProtocol.readSyncMessage(dec, reply, serverDoc, "client");
        if (encoding.length(reply) > 1) send(encoding.toUint8Array(reply));
      } else if (kind === CHANNEL_BLOCK_YJS_MSG_FLUSH) {
        const body = pageDocToMarkdown(
          yXmlFragmentToProseMirrorRootNode(serverDoc.getXmlFragment(CHANNEL_BLOCK_YJS_FRAGMENT), pageSchema),
        ).trim();
        flushedBodies.push(body);
        const committedEncoder = encoding.createEncoder();
        encoding.writeVarUint(committedEncoder, CHANNEL_BLOCK_YJS_MSG_NOTICE);
        encoding.writeVarString(committedEncoder, JSON.stringify({
          type: "committed",
          blockId,
          entityVersion: 2,
          body,
          editedAt: NOW,
        } satisfies ChannelBlockYjsNotice));
        send(encoding.toUint8Array(committedEncoder));
      }
    });
  });

  await stubReferences(browser, [{
    messageId: blockId,
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: "注意。",
    entityVersion: 1,
    from: E2E_USER_SENDER,
    sentAt: NOW,
  }]);
  await fixtureRule(browser, {
    id: "edit-ref-yjs-ticket",
    pattern: new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/${blockId}/yjs$`, "u"),
    method: "POST",
    responder: {
      kind: "json",
      json: {
        protocol: `${CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX}e2e-channel-ref`,
        socketPath: `/ws/channels/${E2E_CHANNEL.id}/blocks/${blockId}/yjs`,
        canEdit: true,
        entityVersion: 1,
        fragment: CHANNEL_BLOCK_YJS_FRAGMENT,
        heartbeat: CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
      },
    },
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
  await expect(browser.getByTestId("page-reference-preview")).toContainText("none");
  await expect(browser.getByTestId("page-reference-preview").locator("strong")).toHaveText("none");

  await channels.nth(0).hover();
  await expect(browser.getByTestId("channel-reference-preview")).toContainText("Where trains ship");
  await channels.nth(0).click();
  await expect(browser).toHaveURL(/release-train/u);

  await browser.goBack();
  await browser.getByTestId("page-reference-chip").click();
  await expect(browser.getByTestId("pages-view")).toBeVisible();
  await expect(browser).toHaveURL(new RegExp(`/pages\\?page=${PAGE_ID}`, "u"));
});
