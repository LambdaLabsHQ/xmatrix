// Run with node --test test/sidepanel-first-reply.mjs after building @xmatrix/protocol.
// Only an actual extension frame exercises companion mode. The Web's new-flow
// test already passed while the side panel was still showing a draft forever.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { CHANNEL_CREATE_KEY_HEADER, channelCreateId } from "../../../packages/protocol/dist/index.js";
import { packageExtension } from "../scripts/package.mjs";

const web = createRequire(new URL("../../web/package.json", import.meta.url));
const { chromium, expect } = web("@playwright/test");
const { WebSocketServer } = web("ws");

async function launchExtension(t, { onRequest, viewport = { width: 390, height: 740 } } = {}) {
  const user = { id: "reader", name: "Reader", email: "reader@example.test" };
  const space = { id: "test-space", name: "Test", ownerId: user.id, members: [{ userId: user.id, role: "owner" }] };
  const session = { token: "local-test", refreshToken: "local-test", user };
  let hubUrl = "";
  const server = onRequest
    ? http.createServer((req, res) => onRequest(req, res, { hubUrl, user, space, session }))
    : null;
  const hub = server ? new WebSocketServer({ server }) : new WebSocketServer({ host: "127.0.0.1", port: 0 });
  if (server) {
    server.listen(0, "127.0.0.1");
    t.after(() => {
      hub.close();
      server.close();
    });
    await once(server, "listening");
    hubUrl = `http://127.0.0.1:${server.address().port}`;
  } else {
    t.after(() => hub.close());
    await once(hub, "listening");
    hubUrl = `http://127.0.0.1:${hub.address().port}`;
  }
  const out = await mkdtemp(path.join(os.tmpdir(), "xmatrix-panel-"));
  let context;
  t.after(async () => {
    await context?.close();
    await rm(out, { recursive: true, force: true });
  });
  await packageExtension({ out, unpacked: true, hubUrl });
  context = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true, viewport,
    args: [`--disable-extensions-except=${out}`, `--load-extension=${out}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  await worker.evaluate(({ session, space }) => chrome.storage.local.set({
    session, lastSpace: space, quickSelectAsked: true,
  }), { session, space });
  return { worker, context, hub, hubUrl, user, space, session };
}

function injectSelection(worker) {
  return worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/selection.js"] });
  });
}

test("the side panel keeps the first question focused until a click below the reply starts a new block", async (t) => {
  const { worker, context, hub, hubUrl, user, space, session } = await launchExtension(t);
  const clients = new Set();
  hub.on("connection", (socket) => {
    socket.on("close", () => clients.delete(socket));
    socket.on("message", (data) => {
      const { type, requestId } = JSON.parse(data);
      if (type === "human_connect") {
        clients.add(socket);
        socket.send(JSON.stringify({ type: "human_connected", user, requestId }));
      }
    });
  });
  const now = new Date().toISOString();
  const question = "Can you read this page?";
  // Some sites use the entire post as the tab title. A 314-character
  // title used to discard even a short, valid URL before the first save.
  const pageTitle = "文".repeat(314);
  let channel;
  let first;
  const posts = [];
  const replies = [];
  await context.route(hubUrl + "/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url()).pathname;
    let json = {};
    if (url === "/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<title>${pageTitle}</title>` });
    if (url === "/api/auth/refresh") json = session;
    if (url === "/api/client-compatibility") json = { compatible: true, code: "compatible", protocolVersion: 2, upgradeUrl: hubUrl };
    if (url === "/api/auth/me") json = { user };
    if (url === "/api/spaces") json = { spaces: [space] };
    if (url === "/api/channels" && req.method() === "POST") {
      const id = await channelCreateId(user.id, await req.headerValue(CHANNEL_CREATE_KEY_HEADER));
      channel = { ...req.postDataJSON(), id, createdBy: user.id, createdAt: now, updatedAt: now, historyHeadSequence: 0 };
      json = { channel };
    }
    if (channel && url === `/api/channels/${channel.id}/messages` && req.method() === "POST") {
      const sent = { ...req.postDataJSON(), messageId: first ? "follow-up" : "first", channelId: channel.id,
        sequence: first ? 4 : 1, entityVersion: 1,
        from: { kind: "user", userId: user.id, label: user.name, email: user.email }, sentAt: now };
      posts.push({ body: sent.body, page: sent.metadata?.browserPage });
      first ??= sent;
      json = { message: sent };
    }
    if (channel && url === "/api/channels/resolve") json = { channels: [channel] };
    if (first && url.endsWith("/history")) json = { messages: [first, ...replies], hasMore: false };
    if (first && url.endsWith("/messages/first")) {
      if (req.method() === "PATCH") first = { ...first, body: req.postDataJSON().body, entityVersion: first.entityVersion + 1 };
      json = { message: first };
    }
    return route.fulfill({ json });
  });
  await context.pages()[0].goto(hubUrl);
  const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ active: true }))[0].id);
  const panel = await context.newPage();
  await panel.goto(new URL(`/src/sidepanel.html?tab=${tabId}`, worker.url()).href);
  const app = panel.frameLocator("#app");
  const field = app.getByLabel("What should happen");
  await expect(field).toBeVisible();
  const original = await field.elementHandle();
  await field.fill(`@codex ${question}`);

  // Wait for the save at the Hub boundary, never for a blur or navigation.
  await expect.poll(() => first?.body).toBe(question);
  const firstPage = { title: pageTitle.slice(0, 299) + "…", href: hubUrl + "/" };
  assert.deepEqual(first.metadata?.browserPage, firstPage);
  await expect.poll(() => worker.evaluate(async (key) => {
    const stored = await chrome.storage.local.get([key, "recentThreads"]);
    return [stored[key]?.page, stored.recentThreads?.[0]?.href];
  }, `askThread:${tabId}`)).toEqual([firstPage.href, firstPage.href]);
  await expect.poll(() => clients.size).toBeGreaterThan(0);
  const message = {
    messageId: "agent-reply", channelId: channel.id, sequence: 2, entityVersion: 1,
    from: { kind: "agent", userId: "agent", instanceId: "agent:1", label: "codex", email: "codex@agent.test" },
    afterMessageId: first.messageId, body: "Yes, I can read this page.", sentAt: new Date().toISOString(),
  };
  function receive(reply) {
    replies.push(reply);
    for (const client of clients) client.send(JSON.stringify({ type: "channel_message_received", message: reply }));
  }
  receive(message);
  const reply = app.getByText(message.body, { exact: true });
  await expect(reply).toBeVisible();
  await expect(reply).toBeInViewport();
  assert.ok(await original.evaluate((node) => node.isConnected && document.activeElement === node));
  assert.ok((await reply.boundingBox()).y > (await original.boundingBox()).y);
  await panel.keyboard.type(" More");
  assert.match(await original.innerText(), /More/u);

  // SPA navigation in the same tab must replace the source for the next
  // message, even if the new title is also longer than the display limit.
  const tab = context.pages()[0];
  const source = app.getByTestId("companion-page-context-strip").getByRole("link");
  await tab.evaluate(() => {
    history.pushState({}, "", "/untitled");
    document.title = "";
  });
  await expect(source).toHaveAttribute("href", hubUrl + "/untitled");
  await tab.evaluate((title) => {
    history.pushState({}, "", "/second?q=1#part");
    document.title = "Next " + title;
  }, pageTitle);
  const nextPage = { title: "Next " + pageTitle.slice(0, 294) + "…", href: hubUrl + "/second?q=1#part" };
  await expect(source).toHaveAttribute("href", nextPage.href);
  await expect(source).toContainText(nextPage.title);

  // The saved question still owns the original editor above the replies.
  // A click on the paper below a long reply must not re-focus that editor.
  const lastLine = "End of the article.";
  const article = {
    ...message, messageId: "article", sequence: 3, afterMessageId: message.messageId,
    body: [...Array.from({ length: 36 }, (_, i) => `Article paragraph ${i + 1}.`), lastLine].join("\n\n"),
  };
  receive(article);
  const timeline = app.locator(".app-message-timeline");
  const end = app.getByText(lastLine, { exact: true });
  await expect(end).toBeVisible();
  await timeline.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect(end).toBeInViewport();
  assert.ok(await original.evaluate((node) => document.activeElement === node && node.getBoundingClientRect().bottom < 0));
  const line = await end.boundingBox();
  await panel.mouse.click(line.x + 30, line.y + line.height + 30);
  const followUp = app.locator('[data-live-block-editor="insert"]');
  await expect(followUp).toBeFocused();
  await expect(followUp).toBeInViewport();
  await expect(end).toBeInViewport();
  assert.ok((await followUp.boundingBox()).y > (await end.boundingBox()).y);
  const cursor = app.locator('[data-testid="document-tail-slot"] [data-local-human-cursor="true"]');
  const flag = cursor.locator("[data-local-human-cursor-flag]");
  await expect(cursor.locator("[data-local-human-cursor-bar]")).toBeVisible();
  // With an empty line the name flag would sit above the placeholder,
  // covering the very last line of the reply.
  await expect(flag).toBeHidden();
  await panel.keyboard.type("A separate question");
  await expect(flag).toBeVisible();
  await expect.poll(() => posts).toEqual([{ body: question, page: firstPage }, { body: "A separate question", page: nextPage }]);
  await expect.poll(() => first.body).toMatch(/More$/u);
  await expect(end).toBeInViewport();

  // Clicking + in the side panel starts a fresh Flow and detaches this tab from the previous one.
  await app.getByRole("button", { name: "Ask about this page" }).click();
  await expect.poll(() => worker.evaluate(async (key) => {
    const stored = await chrome.storage.local.get(key);
    return stored[key] ?? null;
  }, `askThread:${tabId}`)).toBeNull();
});

// Only the packaged selection iframe combines the shared editor, destination
// rows and extension stylesheet. A side panel by itself has no destination list.
test("the selection picker and question share one paper margin, even in a narrow window", async (t) => {
  const { worker, context, hubUrl, space } = await launchExtension(t);
  await context.route(hubUrl + "/**", (route) => route.request().isNavigationRequest()
    ? route.fulfill({ contentType: "text/html", body: "<title>Example</title><p>Select a sentence</p>" })
    : route.fulfill({ json: route.request().url() === hubUrl + "/api/spaces" ? { spaces: [space] } : {} }));
  const [source] = context.pages();
  await source.goto(hubUrl);
  await worker.evaluate(async (spaceId) => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.storage.local.set({
      [`askThread:${tab.id}`]: { spaceId, channelId: "other", title: "Existing conversation" },
    });
  }, space.id);
  const page = await context.newPage();
  await page.goto(hubUrl);
  await injectSelection(worker);
  await page.locator("p").click({ clickCount: 3 });
  const frame = page.frameLocator('iframe[title="Ask xMatrix"]');
  const choices = frame.getByRole("listbox", { name: "Ask in" });
  const existing = choices.getByRole("option", { name: /Existing conversation/ });
  const fresh = choices.getByRole("option", { name: /New conversation/ });
  await expect(fresh).toHaveAttribute("aria-selected", "true");
  const field = frame.getByLabel("Ask about this");
  const paper = frame.locator(".app-composer-box");
  await expect(paper).toHaveCSS("backdrop-filter", "none");
  const hint = frame.locator(".app-composer-hint-overlay");
  await expect(hint).toBeVisible();
  assert.equal((await hint.boundingBox()).x - (await choices.boundingBox()).x, 20);
  await expect(choices.getByText("Ask in", { exact: true })).toHaveCSS("padding-left", "20px");
  await field.fill("Follow up");
  for (const width of [1440, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(paper).toHaveCSS("width", `${Math.min(width - 16, 480)}px`);
    const { x: left, width: paperWidth } = await paper.boundingBox();
    assert.ok(left >= 8 && left + paperWidth <= width - 8);
    for (const text of ["Existing conversation", "New conversation", "About this page only"]) {
      const line = await choices.getByText(text, { exact: true }).boundingBox();
      assert.equal(line.x - left, 20, text);
    }
    const caret = await field.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().left - el.closest(".app-composer-box").getBoundingClientRect().left;
    });
    assert.equal(caret, 20);
  }
  await expect(fresh).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await existing.click();
  await page.mouse.move(1, 1);
  await expect(existing).toHaveAttribute("aria-selected", "true");
  await expect(existing).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(field).toHaveText("Follow up");
});

test("selecting again on a page with an active Flow stays in that Flow without showing the picker", async (t) => {
  const now = new Date().toISOString();
  const createdChannels = [];
  const postedMessages = [];
  const boundChannel = {
    id: "tab-flow",
    spaceId: "test-space",
    name: "Current page Flow",
    mode: "open",
    createdBy: "reader",
    createdAt: now,
    updatedAt: now,
    historyHeadSequence: 1,
  };
  const { worker, context, hub, hubUrl, user, space } = await launchExtension(t, {
    viewport: { width: 1280, height: 800 },
    onRequest(req, res, ctx) {
      const url = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
      if (url === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<title>Article</title><p>First quoted sentence</p><p>Second quoted sentence</p>");
        return;
      }
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        const body = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
        let json = {};
        if (url === "/api/auth/refresh") json = ctx.session;
        else if (url === "/api/client-compatibility") json = { compatible: true, code: "compatible", protocolVersion: 2, upgradeUrl: ctx.hubUrl };
        else if (url === "/api/auth/me") json = { user: ctx.user };
        else if (url === "/api/spaces") json = { spaces: [ctx.space] };
        else if (url === "/api/channels" && req.method === "POST") {
          createdChannels.push(body);
          json = { channel: { ...boundChannel, id: "unexpected-new-flow" } };
        } else if (url === "/api/channels/resolve") json = { channels: [boundChannel] };
        else if (url === `/api/channels/${boundChannel.id}/history`) json = { messages: [], hasMore: false };
        else if (url === `/api/channels/${boundChannel.id}/messages` && req.method === "POST") {
          postedMessages.push(body);
          json = {
            message: {
              ...body,
              messageId: `m-${postedMessages.length}`,
              channelId: boundChannel.id,
              sequence: postedMessages.length + 1,
              entityVersion: 1,
              from: { kind: "user", userId: ctx.user.id, label: ctx.user.name, email: ctx.user.email },
              sentAt: now,
            },
          };
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(json));
      });
    },
  });
  hub.on("connection", (socket) => {
    socket.on("message", (raw) => {
      const { type, requestId } = JSON.parse(raw);
      if (type === "human_connect") socket.send(JSON.stringify({ type: "human_connected", user, requestId }));
    });
  });

  // Bind an existing Flow to this tab and verify selecting text does not show the "Ask in" picker.
  const [page] = context.pages();
  await page.goto(hubUrl);
  await worker.evaluate(async ({ spaceId, channelId, title, href }) => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.storage.local.set({
      [`askThread:${tab.id}`]: { spaceId, channelId, title, page: href },
    });
  }, { spaceId: space.id, channelId: boundChannel.id, title: boundChannel.name, href: `${hubUrl}/` });
  await injectSelection(worker);

  await page.locator("p").first().click({ clickCount: 3 });
  const frame = page.frameLocator('iframe[title="Ask xMatrix"]');
  const field = frame.getByLabel("Ask about this");
  await expect(field).toBeVisible();
  await expect(frame.getByRole("listbox", { name: "Ask in" })).toHaveCount(0);

  // Sending appends straight into the tab's existing Flow rather than creating a new Flow.
  await field.fill("Follow up in same Flow");
  await field.press("Enter");
  await expect.poll(() => postedMessages.length).toBe(1);
  assert.equal(createdChannels.length, 0);
  assert.match(postedMessages[0].body, /First quoted sentence/u);
  assert.match(postedMessages[0].body, /Follow up in same Flow/u);

  // Opening a brand-new tab and selecting text there still offers the "Ask in" picker.
  const freshPage = await context.newPage();
  await freshPage.goto(hubUrl);
  await injectSelection(worker);
  await freshPage.locator("p").nth(1).click({ clickCount: 3 });
  const freshFrame = freshPage.frameLocator('iframe[title="Ask xMatrix"]');
  const picker = freshFrame.getByRole("listbox", { name: "Ask in" });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("option", { name: /Current page Flow/ })).toBeVisible();
  await expect(picker.getByRole("option", { name: /New conversation/ })).toHaveAttribute("aria-selected", "true");
});
