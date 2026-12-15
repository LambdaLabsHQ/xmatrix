import { expect, test, type Page } from "./fixtures";
import fs from "node:fs";
import { videoFixture } from "./recorded-video";
import {
  E2E_CHANNEL, E2E_SPACE, E2E_USER_SENDER, E2E_MOBILE_CONTEXT,
  installWorkspaceStubs, fixtureJson, fixtureChannelCatalog, fixtureRequests, fixtureRule, releaseFixture, routeHumanSocket,
} from "./workspace-fixtures";

test.use(E2E_MOBILE_CONTEXT);

const message = (sequence: number) => ({
  messageId: `resume-${sequence}`, channelId: E2E_CHANNEL.id, sequence,
  from: E2E_USER_SENDER, body: `Foreground message ${sequence}`,
  sentAt: `2026-07-01T00:00:0${sequence}.000Z`,
  reactions: [], annotations: [], attachments: [],
});

test("mobile resume catches up history while an OPEN socket stops delivering", async ({ page }) => {
  let focused = 0;
  await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "user_focus_channel" && frame.channelId === E2E_CHANNEL.id) {
      focused++;
      reply({ type: "channel_history", channelId: frame.channelId,
        requestId: frame.requestId, messages: [message(1)], hasMore: false });
    }
    // Keep readyState OPEN but never answer ping or send subsequent deltas.
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "initial-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages: [message(1)], hasMore: false });
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general");
  await expect(page.getByText("Foreground message 1", { exact: true })).toBeVisible();
  await expect.poll(() => focused).toBeGreaterThan(0);
  await fixtureJson(page, "resumed-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages: [message(1), message(2)], hasMore: false });
  // Let the one-second HTTP cache expire, while remaining below heartbeat timeout.
  await page.waitForTimeout(1_100);
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect(page.getByText("Foreground message 2", { exact: true })).toBeVisible({ timeout: 5_000 });
  expect(await fixtureRequests(page, "resumed-history")).toHaveLength(1);
});

test("a delayed resume page removes a missed deletion but keeps text sent after the uploads", async ({ page }) => {
  await checkVideoResume(page, "versioned");
});

test("a resume page without a revision cannot erase text even when its head covers both live appends", async ({ page }) => {
  await checkVideoResume(page, "missing-revision");
});

test("a hard deletion cannot let an unversioned refresh erase the other text", async ({ page }) => {
  await checkVideoResume(page, "after-deletion");
});

async function checkVideoResume(page: Page, coverage: "versioned" | "missing-revision" | "after-deletion") {
  const clip = videoFixture();
  await page.route("**/e2e-media/*.webm", route => route.fulfill({ contentType: "video/webm", body: clip }));
  const upload = {
    ...message(1), entityVersion: 1, body: "![left.webm](attachment:1) ![right.webm](attachment:2)",
    attachments: ["left", "right"].map(id => ({
      id, kind: "video", name: id + ".webm", mimeType: "video/webm", size: clip.length,
      url: "/e2e-media/" + id + ".webm", width: 32, height: 32,
    })),
  };
  const initial = { messages: [upload, message(2)], hasMore: false, historyHeadSequence: 2,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 } };
  const socket = await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "user_focus_channel") {
      reply({ type: "channel_history", channelId: frame.channelId, requestId: frame.requestId, ...initial });
    }
  });
  const history = "**/api/xmatrix/channels/channel-general/history**";
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureJson(page, "opening", history, initial);
  await page.goto("/app/personal-sspaceperso/channels/general--channel-general");
  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText(message(2).body)).toBeVisible();
  await expect(timeline.locator("video")).toHaveCount(2);
  // The incremental read detects a missed change and requests a full window.
  const changed = { hasMore: false, historyHeadSequence: 2, contentAuthority: { protocolVersion: 1, contentRevision: 2 } };
  // A head alone does not prove deletion. In the second case it even
  // reaches the two messages delivered while this response is held.
  const pageData = coverage === "versioned"
    ? { ...changed, messages: [upload] }
    : { hasMore: false, historyHeadSequence: 4, messages: [upload] };
  await fixtureRule(page, { id: "resume-page", pattern: history,
    responder: { kind: "deferred", json: pageData } });
  await fixtureJson(page, "resume-delta", /channel-general\/history.*afterSequence=/, { ...changed, messages: [] });
  await page.waitForTimeout(1_100);
  if (coverage !== "after-deletion") {
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect.poll(async () => (await fixtureRequests(page, "resume-page")).length).toBeGreaterThan(0);
  }
  const caption = "The new caption";
  socket.send({ type: "channel_message_updated", channelId: E2E_CHANNEL.id,
    contentAuthority: { protocolVersion: 1, contentRevision: 3 },
    message: { ...upload, body: upload.body + "\n\n" + caption, editedAt: message(3).sentAt, entityVersion: 2 } });
  await expect(timeline).toContainText(caption);
  for (const sequence of [3, 4]) {
    socket.send({ type: "channel_message_received", message: message(sequence) });
    await expect(timeline).toContainText(message(sequence).body);
  }
  if (coverage === "after-deletion") {
    socket.send({ type: "channel_message_updated", channelId: E2E_CHANNEL.id,
      contentAuthority: { protocolVersion: 1, contentRevision: 4 },
      message: { ...message(2), body: "", deletedAt: message(5).sentAt, entityVersion: 2 } });
    await expect(timeline).not.toContainText(message(2).body);
    await expect.poll(async () => (await fixtureRequests(page, "resume-page")).length).toBeGreaterThan(0);
  }
  if (coverage !== "versioned") {
    const frames = await page.evaluateHandle((texts) => {
      let missing = false;
      let frame = 0;
      const check = () => {
        const text = document.querySelector(".app-message-timeline")?.textContent;
        if (texts.some(value => !text?.includes(value))) missing = true;
        frame = requestAnimationFrame(check);
      };
      check();
      return () => { cancelAnimationFrame(frame); return missing; };
    }, (coverage === "after-deletion" ? [3, 4] : [2, 3, 4]).map(seq => message(seq).body));
    await releaseFixture(page, "resume-page");
    // Wait for a subsequent live render as well as the deferred fetch.
    socket.send({ type: "channel_message_received", message: message(5) });
    await expect(timeline).toContainText(message(5).body);
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    expect(await frames.evaluate(stop => stop())).toBe(false);
    await frames.dispose();
    if (coverage === "after-deletion") await expect(timeline).not.toContainText(message(2).body);
    else await expect(timeline).toContainText(message(2).body);
  } else {
    await releaseFixture(page, "resume-page");
    await expect(timeline).not.toContainText(message(2).body);
  }
  await expect(timeline.locator("video")).toHaveCount(2);
  await expect(timeline).toContainText(message(3).body);
  await expect(timeline).toContainText(message(4).body);
  await expect(timeline).toContainText(caption);
}

test("mobile list refreshes on foreground without waiting for a socket reconnect", async ({ page }) => {
  await page.routeWebSocket("**/ws/humans*", socket => socket.onMessage(() => undefined));
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels");
  await expect(page.locator(`[data-mobile-channel-row-id="${E2E_CHANNEL.id}"]`)).toBeVisible();
  const freshChannel = { ...E2E_CHANNEL, id: "newly-active", name: "Newly active conversation" };
  await fixtureChannelCatalog(page, "resumed-catalog", [freshChannel, E2E_CHANNEL]);
  // Foreground refresh ignores events within a second of the last one, and the
  // page's own load already sent focus/pageshow; a resume inside that window
  // is swallowed, so step past it the way the history resume above does.
  await page.waitForTimeout(1_100);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("pageshow"));
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.locator('[data-mobile-channel-row-id="newly-active"]')).toBeVisible({ timeout: 5_000 });
  expect((await fixtureRequests(page, "resumed-catalog")).length).toBeGreaterThan(0);
});

test("cold mobile list does not download the document editor", async ({ page }) => {
  const manifest = JSON.parse(fs.readFileSync("dist/app/.vite/manifest.json", "utf8")) as
    Record<string, { file: string; isDynamicEntry?: boolean }>;
  const editor = Object.entries(manifest).find(([key]) => key.endsWith("/page-editor.tsx"));
  expect(editor?.[1].isDynamicEntry, "the document editor has an explicit lazy boundary").toBe(true);
  const requested = new Set<string>();
  page.on("request", request => requested.add(new URL(request.url()).pathname));
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels");
  await expect(page.locator(`[data-mobile-channel-row-id="${E2E_CHANNEL.id}"]`)).toBeVisible();
  const file = editor![1].file;
  expect(requested.has(`/${file}`), `list requested editor asset ${file}`).toBe(false);
});
