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
import { OWN_WEB_APP_EXCLUDE_MATCHES } from "../src/own-web-app.js";

const web = createRequire(new URL("../../web/package.json", import.meta.url));
const { chromium, expect } = web("@playwright/test");
const { WebSocketServer } = web("ws");

async function launchExtension(t, { onRequest, token = "local-test", viewport = { width: 390, height: 740 } } = {}) {
  const user = { id: "reader", name: "Reader", email: "reader@example.test" };
  const space = { id: "test-space", name: "Test", ownerId: user.id, members: [{ userId: user.id, role: "owner" }] };
  const session = { token, refreshToken: "local-test", user };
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

async function openPanelBeside(context, worker, url) {
  await context.pages()[0].goto(url);
  const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ active: true }))[0].id);
  const panel = await context.newPage();
  await panel.goto(new URL(`/src/sidepanel.html?tab=${tabId}`, worker.url()).href);
  return { tabId, panel, app: panel.frameLocator("#app") };
}

test("the side panel keeps the first question focused until a click below the reply starts a new block", async (t) => {
  // The Hub can reject the token before local expiry. The packaged frame must
  // ask its owning worker for a replacement without losing the opening block.
  const nowSeconds = Math.floor(Date.now() / 1000);
  const jwt = (exp) => `h.${Buffer.from(JSON.stringify({ sub: "reader", exp })).toString("base64url")}.s`;
  const token = jwt(nowSeconds + 1800);
  const replacement = jwt(nowSeconds + 3600);
  const { worker, context, hub, hubUrl, user, space, session } = await launchExtension(t, { token });
  const openingAttempts = [];
  let renewals = 0;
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
    if (url === "/api/auth/refresh") {
      renewals += 1;
      json = { ...session, token: replacement };
    }
    if (url === "/api/client-compatibility") json = { compatible: true, code: "compatible", protocolVersion: 2, upgradeUrl: hubUrl };
    if (url === "/api/auth/me") json = { user };
    if (url === "/api/spaces") json = { spaces: [space] };
    if (url === "/api/channels" && req.method() === "POST") {
      const id = await channelCreateId(user.id, await req.headerValue(CHANNEL_CREATE_KEY_HEADER));
      channel = { ...req.postDataJSON(), id, createdBy: user.id, createdAt: now, updatedAt: now, historyHeadSequence: 0 };
      json = { channel };
    }
    if (channel && url === `/api/channels/${channel.id}/messages` && req.method() === "POST") {
      if (!first) {
        const auth = await req.headerValue("authorization");
        openingAttempts.push({ auth, body: req.postData() });
        if (auth !== `Bearer ${replacement}`) return route.fulfill({ status: 401, json: { error: "Sign in again" } });
      }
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
  const { tabId, panel, app } = await openPanelBeside(context, worker, hubUrl);
  const field = app.getByLabel("What should happen");
  await expect(field).toBeVisible();
  const original = await field.elementHandle();
  await field.fill(`@codex ${question}`);

  // Wait for the save at the Hub boundary, never for a blur or navigation.
  await expect.poll(() => first?.body).toBe(question);
  assert.equal(renewals, 1);
  assert.deepEqual(openingAttempts.map(({ auth }) => auth), [`Bearer ${token}`, `Bearer ${replacement}`]);
  assert.equal(openingAttempts[1].body, openingAttempts[0].body);
  assert.ok(first.clientMessageId);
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
test("the selection picker and live document share one paper margin, even in a narrow window", async (t) => {
  const { worker, context, hub, hubUrl, user, space, session } = await launchExtension(t);
  hub.on("connection", (socket) => {
    socket.on("message", (data) => {
      const { type, requestId } = JSON.parse(data);
      if (type === "human_connect") socket.send(JSON.stringify({ type: "human_connected", user, requestId }));
    });
  });
  const now = new Date().toISOString();
  const otherChannel = {
    id: "other", spaceId: space.id, name: "Existing conversation",
    mode: "open", createdBy: user.id, createdAt: now, updatedAt: now, historyHeadSequence: 0,
  };
  await context.route(hubUrl + "/**", (route) => {
    if (route.request().isNavigationRequest()) {
      return route.fulfill({ contentType: "text/html", body: "<title>Example</title><p>Select a sentence</p>" });
    }
    const url = new URL(route.request().url()).pathname;
    let json = {};
    if (url === "/api/auth/refresh") json = session;
    else if (url === "/api/client-compatibility") json = { compatible: true, code: "compatible", protocolVersion: 2, upgradeUrl: hubUrl };
    else if (url === "/api/auth/me") json = { user };
    else if (url === "/api/spaces") json = { spaces: [space] };
    else if (url === "/api/channels/page") json = { rows: [{ channel: otherChannel }], nextCursor: null };
    else if (url === "/api/channels/resolve") json = { channels: [otherChannel] };
    else if (url === `/api/channels/${otherChannel.id}/history`) json = { messages: [], hasMore: false };
    return route.fulfill({ json });
  });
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
  // Opens directly into the live document card (no legacy AskCaptureInput box).
  await expect(frame.locator(".app-composer-box")).toHaveCount(0);
  const app = frame.frameLocator('iframe[title="xMatrix conversation"]');
  const field = app.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
  await expect(field).toBeVisible({ timeout: 10_000 });
  await expect(field).toBeFocused({ timeout: 10_000 });
  // Single selected passage stays hidden inside the floating live document.
  await expect(app.getByTestId("staged-quote-slip")).toHaveCount(0);
  await expect(app.getByTestId("document-tail-slot")).toHaveAttribute("data-staged-quote-hidden", "true");
  const card = frame.locator(".ask-thread-card");
  await expect(choices.getByText("Ask in", { exact: true })).toHaveCSS("padding-left", "20px");
  // The first autosave binds the tab and dismisses the destination picker.
  // Finish measuring and choosing a destination before starting that save.
  for (const width of [1440, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(card).toBeVisible();
    const { x: left, width: cardWidth } = await card.boundingBox();
    assert.ok(left >= 8 && left + cardWidth <= width - 8);
    for (const text of ["Existing conversation", "New conversation", "About this page only"]) {
      const line = await choices.getByText(text, { exact: true }).boundingBox();
      assert.equal(Math.round(line.x - left), 20, text);
    }
  }
  await expect(fresh).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await existing.click();
  await page.mouse.move(1, 1);
  await expect(existing).toHaveAttribute("aria-selected", "true");
  await expect(existing).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(field).toBeFocused();
  await page.keyboard.type("Follow up");
  await expect(field).toContainText("Follow up");
});

test("selecting on a bound-Flow page opens the inline live document with zero-leak staged quote, rich copy, IME cancel, and unified commit", async (t) => {
  const now = new Date().toISOString();
  const createdChannels = [];
  const postedMessages = [];
  const patchedMessages = [];
  const draftFrames = [];
  const boundChannel = {
    id: "tab-flow",
    spaceId: "test-space",
    name: "Current page Flow",
    mode: "open",
    createdBy: "reader",
    createdAt: now,
    updatedAt: now,
    historyHeadSequence: 2,
  };
  const historyMessages = [
    {
      messageId: "hist-1",
      channelId: boundChannel.id,
      sequence: 1,
      entityVersion: 1,
      from: { kind: "user", userId: "reader", label: "Reader", email: "reader@example.test" },
      body: "Initial question about this paper",
      sentAt: now,
    },
    {
      messageId: "hist-2",
      channelId: boundChannel.id,
      sequence: 2,
      entityVersion: 1,
      from: { kind: "agent", userId: "agent", instanceId: "agent:1", label: "codex", email: "codex@agent.test" },
      afterMessageId: "hist-1",
      body: "Here is the prior Agent answer in this Flow.",
      sentAt: now,
    },
  ];
  const { worker, context, hub, hubUrl, user, space } = await launchExtension(t, {
    viewport: { width: 1280, height: 800 },
    onRequest(req, res, ctx) {
      const url = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
      if (url === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(
          "<title>Article</title><div style='height:1800px;padding:40px'>"
          + "<p id='p1'>First <b>quoted</b> <a href='https://example.test/ref'>sentence</a> here</p>"
          + "<p id='p2'>Second highlighted paragraph for re-selection</p>"
          + "<p id='p3'>Third quote for Enter-only commit</p>"
          + "<p id='p4'>Fourth quote for multi-quote flow</p>"
          + "</div>",
        );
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
        else if (url === `/api/channels/${boundChannel.id}/history`) json = { messages: historyMessages, hasMore: false };
        else if (url === `/api/channels/${boundChannel.id}/messages` && req.method === "POST") {
          const existing = body.clientMessageId
            ? postedMessages.find((m) => m.clientMessageId === body.clientMessageId)
            : null;
          if (existing) {
            json = { message: existing };
          } else {
            const msg = {
              ...body,
              messageId: `m-${postedMessages.length + 1}`,
              channelId: boundChannel.id,
              sequence: historyMessages.length + postedMessages.length + 1,
              entityVersion: 1,
              from: { kind: "user", userId: ctx.user.id, label: ctx.user.name, email: ctx.user.email },
              sentAt: now,
            };
            postedMessages.push(msg);
            historyMessages.push(msg);
            json = { message: msg };
          }
        } else if (url.startsWith(`/api/channels/${boundChannel.id}/messages/`) && req.method === "PATCH") {
          const messageId = url.split("/").pop();
          const existing = historyMessages.find((m) => m.messageId === messageId);
          if (existing) {
            existing.body = body.body;
            existing.entityVersion += 1;
          }
          patchedMessages.push({ messageId, body: body.body });
          json = { message: existing ?? { messageId, body: body.body, entityVersion: 2 } };
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(json));
      });
    },
  });
  hub.on("connection", (socket) => {
    socket.on("message", (raw) => {
      const frame = JSON.parse(raw);
      if (frame.type === "human_connect") {
        socket.send(JSON.stringify({ type: "human_connected", user, requestId: frame.requestId }));
      } else if (frame.type === "user_live_block_draft") {
        draftFrames.push(frame);
      }
    });
  });

  // Bind an existing Flow to this tab and verify selecting text opens the inline live document directly.
  const [page] = context.pages();
  await page.goto(hubUrl);
  const bindActiveTab = () => worker.evaluate(async ({ spaceId, channelId, title, href }) => {
    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.storage.local.set({
      [`askThread:${tab.id}`]: { spaceId, channelId, title, page: href },
    });
    return tab.id;
  }, { spaceId: space.id, channelId: boundChannel.id, title: boundChannel.name, href: `${hubUrl}/` });
  const tabId = await bindActiveTab();
  await injectSelection(worker);

  // 1) Selecting text on bound-Flow page opens InlineThreadCard directly (no Ask bar, no Ask in picker).
  // Single passage stays visually hidden inside the popover (it is already highlighted on the webpage).
  await page.locator("#p1").click({ clickCount: 3 });
  const outer = page.frameLocator('iframe[title="Ask xMatrix"]');
  await expect(outer.getByLabel("Ask about this")).toHaveCount(0);
  await expect(outer.getByRole("listbox", { name: "Ask in" })).toHaveCount(0);
  const app = outer.frameLocator('iframe[title="xMatrix conversation"]');
  const slip = app.getByTestId("staged-quote-slip");
  const tailSlot = app.getByTestId("document-tail-slot");
  const tailEditor = app.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
  await expect(tailEditor).toBeVisible({ timeout: 10_000 });
  await expect(tailEditor).toBeFocused({ timeout: 10_000 });
  await expect(tailSlot).toHaveAttribute("data-staged-quote-hidden", "true");
  await expect(slip).toHaveCount(0);

  // Wait > 600ms (> LIVE_BLOCK_AUTOCOMMIT_MS = 450ms) and assert ZERO Hub writes and ZERO live_block_draft broadcasts!
  await page.waitForTimeout(650);
  await expect(tailEditor).toBeInViewport({ ratio: 1 });
  assert.equal(postedMessages.length, 0, "staging a quote must never POST to Hub");
  assert.equal(patchedMessages.length, 0, "staging a quote must never PATCH to Hub");
  assert.equal(draftFrames.length, 0, "opening history and staging a quote must emit 0 user_live_block_draft frames");

  // 2) Synchronous Cmd+C while focused inside the card copies BOTH plain text and rich HTML of the host selection.
  const copied = await app.locator("body").evaluate(() => {
    const dt = new DataTransfer();
    const ev = new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: dt });
    document.activeElement?.dispatchEvent(ev);
    return { prevented: ev.defaultPrevented, text: dt.getData("text/plain"), html: dt.getData("text/html") };
  });
  assert.equal(copied.prevented, true);
  assert.equal(copied.text, "First quoted sentence here");
  assert.match(copied.html, /<b>quoted<\/b>/u);
  assert.match(copied.html, /href="https:\/\/example\.test\/ref"/u);

  // 3) Re-selecting a second paragraph updates the hidden staged quote in place WITHOUT jumping the card or writing.
  const boxBefore = await page.locator('iframe[title="Ask xMatrix"]').boundingBox();
  await page.locator("#p2").click({ clickCount: 3 });
  await page.waitForTimeout(200);
  await expect(tailSlot).toHaveAttribute("data-staged-quote-hidden", "true");
  await expect(slip).toHaveCount(0);
  const boxAfter = await page.locator('iframe[title="Ask xMatrix"]').boundingBox();
  assert.equal(Math.round(boxAfter.x), Math.round(boxBefore.x), "card x must not jump on re-selection");
  assert.equal(Math.round(boxAfter.y), Math.round(boxBefore.y), "card y must not jump on re-selection");
  assert.equal(postedMessages.length, 0);
  assert.equal(draftFrames.length, 0);

  // 4) Pressing Escape in unengaged Peek state dismisses to right-edge dock and clears chrome.storage.session['ask:<tabId>'].
  await page.keyboard.press("Escape");
  await expect(outer.locator(".ask-edge-dock")).toBeVisible();
  await expect.poll(() => worker.evaluate(async (key) => (await chrome.storage.session.get(key))[key] ?? null, `ask:${tabId}`)).toBeNull();
  assert.equal(postedMessages.length, 0);

  // 5) Re-open by selecting #p1, simulate Chinese IME composition pause (>500ms) + Esc cancel -> 0 writes!
  await page.locator("#p1").click({ clickCount: 3 });
  await expect(tailSlot).toHaveAttribute("data-staged-quote-hidden", "true");
  await expect(tailEditor).toBeFocused();
  // Ask Chromium to actually modify the editable range. Synthetic DOM
  // events alone leave it blank and cannot catch residual pinyin.
  const askFrame = page.frames().find((frame) => frame.url().includes("/app/ask.html"));
  const input = await context.newCDPSession(askFrame);
  const compose = (text) => input.send("Input.imeSetComposition", {
    text, selectionStart: text.length, selectionEnd: text.length,
  });
  await compose("ni");
  await page.waitForTimeout(80);
  await compose("nihao");
  await expect(tailEditor).toContainText("nihao");
  await page.waitForTimeout(550);
  await compose("");
  await input.detach();
  await page.waitForTimeout(550);
  await expect(tailEditor).toHaveText("");
  assert.equal(postedMessages.length, 0, "cancelled IME composition must not commit staged quote");
  assert.equal(draftFrames.length, 0, "pre-edit text must not reach collaborators");
  await expect(tailSlot).toHaveAttribute("data-staged-quote-hidden", "true");

  // 6) Now type real prose: commits ONE unified block with attributed quote + prose + browserPage,
  // hides the redundant single quote inside the floating popover, and subsequent typing edits in place WITHOUT losing the quote.
  await page.keyboard.type("Why does it work this way?");
  await expect.poll(() => postedMessages.length, { timeout: 5_000 }).toBe(1);
  assert.equal(createdChannels.length, 0);
  assert.match(postedMessages[0].body, /^> First quoted sentence here\n\n— \[Article\]\(/u);
  assert.match(postedMessages[0].body, /Why does it work this way\?/u);
  assert.equal(postedMessages[0].metadata?.browserPage?.href, `${hubUrl}/`);
  await expect(slip).toHaveCount(0);

  const landed = app.locator('[data-attributed-quote="body"]').filter({ hasText: "First quoted sentence here" }).first();
  await expect(landed).toBeHidden();
  const firstMsgTop = await app.getByText("Initial question about this paper", { exact: true }).first()
    .evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(firstMsgTop <= 16, `expected first block near top of inline popover, got ${firstMsgTop}px`);
  const proseMetrics = await app.locator("p").filter({ hasText: "Why does it work this way?" }).first()
    .evaluate((el) => ({ marginTop: parseFloat(getComputedStyle(el).marginTop), top: el.getBoundingClientRect().top }));
  assert.equal(proseMetrics.marginTop, 0, `expected hidden quote sibling prose margin-top 0, got ${proseMetrics.marginTop}px`);

  // Continue typing in the same bound editor -> PATCH keeps the attributed quote intact.
  await page.keyboard.type(" More details.");
  await expect.poll(() => patchedMessages.length, { timeout: 5_000 }).toBeGreaterThanOrEqual(1);
  assert.match(patchedMessages.at(-1).body, /^> First quoted sentence here\n\n— \[Article\]\(/u);
  assert.match(patchedMessages.at(-1).body, /Why does it work this way\? More details\./u);

  // 7) Multi-quote in the same open session: select #p4 while bound block is active -> stages in compact position="after" chip,
  // zero premature write, then typing appends quote + prose into the SAME block!
  const patchCountBeforeMulti = patchedMessages.length;
  await page.locator("#p4").click({ clickCount: 3 });
  await expect(slip).toBeVisible();
  await expect(slip).toHaveAttribute("data-staged-quote-position", "after");
  await expect(slip).toHaveAttribute("data-staged-quote-compact", "true");
  await expect(slip).toContainText("Fourth quote for multi-quote flow");
  await page.waitForTimeout(550);
  assert.equal(patchedMessages.length, patchCountBeforeMulti, "staging follow-up quote must not write before typing");
  await page.keyboard.type("Compare this too");
  await expect.poll(() => patchedMessages.length, { timeout: 5_000 }).toBeGreaterThan(patchCountBeforeMulti);
  assert.match(patchedMessages.at(-1).body, /First quoted sentence here/u);
  assert.match(patchedMessages.at(-1).body, /Fourth quote for multi-quote flow/u);
  assert.match(patchedMessages.at(-1).body, /Compare this too/u);

  // 8) Minimize to dock, reopen with #p3, scroll in unengaged Peek -> dismisses cleanly to dock,
  // then reopen with #p3 and press Enter with empty prose -> starts a NEW block with quote only!
  await outer.getByRole("button", { name: "Minimize to right edge" }).click();
  await expect(outer.locator(".ask-edge-dock")).toBeVisible();
  await page.locator("#p3").click({ clickCount: 3 });
  await expect(tailSlot).toHaveAttribute("data-staged-quote-hidden", "true");
  await page.waitForTimeout(200);
  await page.evaluate(() => window.scrollBy(0, 120));
  await expect(outer.locator(".ask-edge-dock")).toBeVisible();
  assert.equal(postedMessages.length, 1, "scroll-dismiss in Peek must never commit");

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator("#p3").click({ clickCount: 3 });
  await expect(tailSlot).toHaveAttribute("data-staged-quote-hidden", "true");
  await expect(tailEditor).toBeFocused();

  // Simulate one large incoming reply while the selection is still local.
  const reply = {
    ...historyMessages[1], messageId: "long-reply", sequence: historyMessages.length + 1,
    afterMessageId: postedMessages[0].messageId, body: "A new paragraph.\n\n".repeat(36) + "Last line of the reply.",
  };
  historyMessages.push(reply);
  for (const socket of hub.clients) socket.send(JSON.stringify({ type: "channel_message_received", message: reply }));
  await expect(app.getByText("Last line of the reply.", { exact: true }).first()).toBeVisible();
  await expect(tailEditor).toBeInViewport({ ratio: 1 });
  assert.equal(postedMessages.length, 1, "a reply must not publish the staged quote");
  await page.keyboard.press("Enter");
  await expect.poll(() => postedMessages.length, { timeout: 5_000 }).toBe(2);
  assert.match(postedMessages[1].body, /^> Third quote for Enter-only commit\n\n— \[Article\]\(/u);

  // 8b) Cold-open 20-character rapid typing (starting ~60ms after selection before nested editor finishes mounting):
  // every character arrives in exact order with zero drops or duplicates.
  const fastTab = await context.newPage();
  await fastTab.goto(hubUrl);
  await bindActiveTab();
  await injectSelection(worker);
  await fastTab.locator("#p2").click({ clickCount: 3 });
  await fastTab.waitForTimeout(60);
  const rapidText = "0123456789abcdefghij";
  await fastTab.keyboard.type(rapidText, { delay: 15 });
  await expect.poll(() => postedMessages.length, { timeout: 10_000 }).toBe(3);
  assert.match(postedMessages[2].body, /^> Second highlighted paragraph for re-selection\n\n— \[Article\]\(/u);
  assert.ok(postedMessages[2].body.endsWith(rapidText), `expected exact rapid typing tail "${rapidText}", got: ${JSON.stringify(postedMessages[2].body)}`);
  await fastTab.close();

  // 8c) Closing the tab 50ms after confirming Chinese (before 450ms auto-commit) flushes via SW outbox,
  // while closing after highlight-only or uncommitted Pinyin sends 0 messages.
  const openBoundTab = async () => {
    const tabPage = await context.newPage();
    await tabPage.goto(hubUrl);
    await bindActiveTab();
    await injectSelection(worker);
    return tabPage;
  };
  // A real selection from an IME replaces its live pre-edit. No follow-up key or blur
  // should be necessary to save it, and the discarded pinyin must stay local.
  const confirmedTab = await openBoundTab();
  await confirmedTab.locator("#p1").click({ clickCount: 3 });
  const confirmedApp = confirmedTab.frameLocator('iframe[title="Ask xMatrix"]').frameLocator('iframe[title="xMatrix conversation"]');
  const confirmedEditor = confirmedApp.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
  await expect(confirmedEditor).toBeFocused({ timeout: 10_000 });
  const imeInput = await context.newCDPSession(confirmedTab.frames().find((frame) => frame.url().includes("/app/ask.html")));
  const beforeConfirm = postedMessages.length;
  const patchesBeforeConfirm = patchedMessages.length;
  const question = "潮水为什么会退去？";
  await imeInput.send("Input.imeSetComposition", { text: "chaoshui", selectionStart: 8, selectionEnd: 8 });
  await expect(confirmedEditor).toContainText("chaoshui");
  await confirmedTab.waitForTimeout(800);
  assert.equal(postedMessages.length, beforeConfirm);
  await imeInput.send("Input.insertText", { text: question });
  await expect.poll(() => postedMessages.length, { timeout: 5_000 }).toBe(beforeConfirm + 1);
  await expect(confirmedApp.getByTestId("staged-quote-slip")).toHaveCount(0);
  await confirmedTab.waitForTimeout(1_600);
  const saved = postedMessages[beforeConfirm];
  assert.equal(saved.launch, true);
  assert.match(saved.body, /^> First quoted sentence here\n\n— \[Article\]\(/u);
  assert.equal(saved.body.split(question).length, 2);
  assert.ok(saved.body.endsWith(question));
  assert.equal(JSON.stringify([saved, ...draftFrames]).includes("chaoshui"), false);
  assert.equal(postedMessages.length, beforeConfirm + 1);
  assert.equal(patchedMessages.length, patchesBeforeConfirm);
  await imeInput.detach();
  await confirmedTab.close();

  const countBeforeCloseTests = postedMessages.length;

  // Highlight-only + close tab -> 0 messages.
  const highlightOnlyTab = await openBoundTab();
  await highlightOnlyTab.locator("#p1").click({ clickCount: 3 });
  const hoApp = highlightOnlyTab.frameLocator('iframe[title="Ask xMatrix"]').frameLocator('iframe[title="xMatrix conversation"]');
  await expect(hoApp.getByTestId("document-tail-slot")).toHaveAttribute("data-staged-quote-hidden", "true", { timeout: 10_000 });
  await highlightOnlyTab.close();
  await page.waitForTimeout(300);
  assert.equal(postedMessages.length, countBeforeCloseTests, "closing tab after highlight-only must send 0 messages");

  // Uncommitted IME Pinyin + close tab -> 0 messages.
  const imeCloseTab = await openBoundTab();
  await imeCloseTab.locator("#p1").click({ clickCount: 3 });
  const imeApp = imeCloseTab.frameLocator('iframe[title="Ask xMatrix"]').frameLocator('iframe[title="xMatrix conversation"]');
  const imeEditor = imeApp.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
  await expect(imeEditor).toBeFocused({ timeout: 10_000 });
  const interrupted = await context.newCDPSession(imeCloseTab.frames().find((frame) => frame.url().includes("/app/ask.html")));
  await interrupted.send("Input.imeSetComposition", { text: "nihao", selectionStart: 5, selectionEnd: 5 });
  await expect(imeEditor).toContainText("nihao");
  await imeEditor.evaluate((el) => {
    // Moving focus can also end composition with nonempty text. It is not acceptance.
    const other = document.createElement("input");
    el.ownerDocument.body.appendChild(other);
    other.focus();
  });
  await imeCloseTab.waitForTimeout(650);
  assert.equal(postedMessages.length, countBeforeCloseTests);
  assert.equal(JSON.stringify(draftFrames).includes("nihao"), false);
  await interrupted.detach();
  await imeCloseTab.close();
  await page.waitForTimeout(300);
  assert.equal(postedMessages.length, countBeforeCloseTests, "closing tab during uncommitted IME must send 0 messages");

  // Confirmed Chinese + close tab 50ms later (well before 450ms auto-commit) -> 1 message delivered via SW outbox!
  const closeFastTab = await openBoundTab();
  await closeFastTab.locator("#p1").click({ clickCount: 3 });
  const cfApp = closeFastTab.frameLocator('iframe[title="Ask xMatrix"]').frameLocator('iframe[title="xMatrix conversation"]');
  const cfEditor = cfApp.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
  await expect(cfEditor).toBeFocused({ timeout: 10_000 });
  const quickIme = await context.newCDPSession(closeFastTab.frames().find((frame) => frame.url().includes("/app/ask.html")));
  await quickIme.send("Input.imeSetComposition", { text: "guan", selectionStart: 4, selectionEnd: 4 });
  await quickIme.send("Input.insertText", { text: "关标签前确认的中文" });
  await closeFastTab.waitForTimeout(50);
  await closeFastTab.close();
  await expect.poll(() => postedMessages.length, { timeout: 10_000 }).toBe(countBeforeCloseTests + 1);
  assert.match(postedMessages.at(-1).body, /^> First quoted sentence here\n\n— \[Article\]\(/u);
  assert.match(postedMessages.at(-1).body, /关标签前确认的中文/u);

  // 9) Clicking the inline card's title bar must keep focus inside the live tail editor (never trapping
  // keystrokes or Backspace inside the outer `#ask-input` early catcher), and opening a brand-new tab
  // with the "Ask in" picker must route typing after clicking the picker heading straight to the visible composer.
  const headerTestTab = await openBoundTab();
  await headerTestTab.locator("#p1").click({ clickCount: 3 });
  const htOuter = headerTestTab.frameLocator('iframe[title="Ask xMatrix"]');
  const htApp = htOuter.frameLocator('iframe[title="xMatrix conversation"]');
  const htEditor = htApp.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
  await expect(htEditor).toBeFocused({ timeout: 10_000 });
  await htOuter.getByText("Current page Flow", { exact: true }).click();
  await headerTestTab.keyboard.type("abcd");
  await headerTestTab.keyboard.press("Backspace");
  await headerTestTab.keyboard.press("Backspace");
  await expect(htEditor).toBeFocused();
  await expect(htEditor).toHaveText("ab");
  assert.equal(await htOuter.locator("#ask-input").inputValue(), "");
  await headerTestTab.close();

  const freshPage = await context.newPage();
  await freshPage.goto(hubUrl);
  await injectSelection(worker);
  await freshPage.locator("#p2").click({ clickCount: 3 });
  const freshFrame = freshPage.frameLocator('iframe[title="Ask xMatrix"]');
  const picker = freshFrame.getByRole("listbox", { name: "Ask in" });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("option", { name: /Current page Flow/ })).toBeVisible();
  await expect(picker.getByRole("option", { name: /New conversation/ })).toHaveAttribute("aria-selected", "true");
  const freshApp = freshFrame.frameLocator('iframe[title="xMatrix conversation"]');
  const freshEditor = freshApp.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
  // Immediate typing after selection on a brand-new tab (without clicking the input) lands in the live document editor!
  await expect(freshEditor).toBeFocused({ timeout: 10_000 });
  await freshPage.keyboard.type("Visible ");
  await picker.getByText("Ask in", { exact: true }).click();
  await freshPage.keyboard.type("question?");
  await freshPage.keyboard.press("Backspace");
  await expect(freshEditor).toHaveText("Visible question");
  assert.equal(await freshFrame.locator("#ask-input").inputValue(), "");
});

test("opening the side panel unsigned-in silently signs in from the browser web session without showing a device code", async (t) => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const validJwt = `h.${Buffer.from(JSON.stringify({ sub: "reader", exp: nowSeconds + 3600 })).toString("base64url")}.s`;
  const cookieCalls = [];
  const { worker, context, hubUrl, user, space } = await launchExtension(t, {
    token: validJwt,
    onRequest: (req, res) => {
      const pathname = new URL(req.url, hubUrl).pathname;
      if (pathname === "/api/auth/extension/session" && req.method === "POST") {
        cookieCalls.push({
          origin: req.headers.origin,
          platform: req.headers["x-xmatrix-client-platform"],
          cookie: req.headers.cookie,
        });
        res.writeHead(200, {
          "content-type": "application/json",
          "access-control-allow-origin": req.headers.origin ?? "*",
          "access-control-allow-credentials": "true",
        });
        res.end(JSON.stringify({
          signedIn: true,
          token: validJwt,
          refreshToken: "refresh-cookie-1",
          user,
          hubUrl,
          relayUrl: hubUrl,
        }));
        return;
      }
      if (pathname === "/api/client-compatibility") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ compatible: true, code: "compatible", protocolVersion: 2, upgradeUrl: hubUrl }));
        return;
      }
      if (pathname === "/api/auth/me") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ user }));
        return;
      }
      if (pathname === "/api/spaces") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ spaces: [space] }));
        return;
      }
      if (pathname === "/api/channels/resolve") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ channels: [] }));
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<title>Test page</title>");
    },
  });

  // Seed a browser session cookie for the Hub origin and clear the extension's stored session.
  await context.addCookies([{ name: "better-auth.session_token", value: "web-cookie-123", url: hubUrl }]);
  await worker.evaluate(() => chrome.storage.local.remove(["session", "signedOutExplicitly"]));

  // The side panel silently exchanges the web cookie and opens straight into the app without clicking Sign in.
  const { app } = await openPanelBeside(context, worker, hubUrl);
  await expect(app.getByLabel("What should happen")).toBeVisible({ timeout: 10_000 });
  assert.equal(cookieCalls.length, 1);
  assert.equal(cookieCalls[0].origin, "chrome-extension://kaickfjmldmlelnfijaahialjpnebnak");
  assert.equal(cookieCalls[0].platform, "chrome-extension");
  assert.match(cookieCalls[0].cookie ?? "", /better-auth\.session_token=web-cookie-123/u);
});

test("Chromium accepts OWN_WEB_APP_EXCLUDE_MATCHES and per-tab action/sidePanel disable APIs", async (t) => {
  const { worker, context, hubUrl } = await launchExtension(t);
  await context.route(`${hubUrl}/**`, (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><title>Hub</title><p>hello</p>",
  }));
  await context.pages()[0].goto(hubUrl);

  // Verify real Chromium MV3 accepts every excludeMatches pattern we register for the selection script
  // and that per-tab action/sidePanel disable/enable calls used on own Web App tabs succeed cleanly.
  const result = await worker.evaluate(async (excludeMatches) => {
    await chrome.scripting.registerContentScripts([{
      id: "verify-own-webapp-excludes",
      matches: ["https://*/*", "http://*/*"],
      excludeMatches,
      js: ["src/selection.js"],
      runAt: "document_idle",
    }]);
    const list = await chrome.scripting.getRegisteredContentScripts({ ids: ["verify-own-webapp-excludes"] });
    await chrome.scripting.unregisterContentScripts({ ids: ["verify-own-webapp-excludes"] });

    const [tab] = await chrome.tabs.query({ active: true });
    await chrome.action.disable(tab.id);
    await chrome.action.setTitle({ tabId: tab.id, title: "Already in xMatrix" });
    await chrome.sidePanel.setOptions({ tabId: tab.id, enabled: false });
    await chrome.action.enable(tab.id);
    await chrome.action.setTitle({ tabId: tab.id, title: "Open xMatrix" });
    return { excludeMatches: list[0]?.excludeMatches ?? [], tabId: tab.id };
  }, [...OWN_WEB_APP_EXCLUDE_MATCHES]);
  assert.deepEqual(result.excludeMatches, [...OWN_WEB_APP_EXCLUDE_MATCHES]);
  assert.ok(Number.isInteger(result.tabId));
});
