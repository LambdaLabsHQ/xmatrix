import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { type Locator, type Page } from "@playwright/test";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_SPACE,
  fixtureJson,
  fixtureRequestBodies,
  fixtureRequests,
  fixtureRule,
  installWorkspaceStubs,
  openGeneralChannelWithHistory,
  openWorkspaceWithStubs,
  releaseFixture,
  routeHumanSocket,
} from "./workspace-fixtures";


test.use(E2E_DESKTOP_CONTEXT);

test("desktop channels sidebar resize handle has no visible line", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const handle = page.getByRole("separator", { name: "Resize sidebar" });
  await expect(handle).toBeVisible();
  await expect(handle.locator("*")).toHaveCount(0);
  await expect(handle).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("rail destinations reuse the chat list resize handle", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const handle = page.getByRole("separator", { name: "Resize sidebar" });

  for (const view of ["apps", "team", "settings", "pages"]) {
    await page.goto(`/app/personal-sspaceperso/${view}`);
    await expect(handle).toHaveCount(1);
    await expect(handle).toBeVisible();
    const column = page.locator(view === "pages" ? ".app-workspace-panel > .app-sidebar" : ".app-tool-list");
    await expect.poll(async () => {
      const [grip, list] = await Promise.all([handle.boundingBox(), column.boundingBox()]);
      return grip && list ? Math.abs(grip.x + grip.width / 2 - list.x - list.width) : Infinity;
    }, { message: `${view} handle aligns with the visible list edge` }).toBeLessThan(12);
  }

  // Agents is a matrix with no list beside it, so it has no column to resize.
  await page.goto("/app/personal-sspaceperso/status");
  await expect(page.locator(".app-main").getByRole("heading", { level: 1, name: "System Overview" })).toBeVisible();
  await expect(handle).toHaveCount(0);
  await expect(page.locator(".app-tool-list")).toHaveCount(0);

  await page.goto("/app/personal-sspaceperso/settings");
  const list = page.locator(".app-tool-list");
  await expect(list).toBeVisible();
  // Settings can paint its list before the shared drag handle is ready.
  await handle.hover();
  const before = (await list.boundingBox())!.width;
  const grip = (await handle.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 64, grip.y + 40);
  await page.mouse.up();
  await expect.poll(async () => (await list.boundingBox())?.width ?? 0).toBeGreaterThan(before + 32);

  await page.getByRole("button", { name: "Workspace", exact: true }).click();
  const sidebar = page.locator(".app-workspace-panel > .app-sidebar");
  await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBeGreaterThan(before + 32);
});

test("hovered channel rows stay on the sidebar compositor surface", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const row = page.locator(`[data-channel-row-id="${E2E_CHANNEL.id}"]`);
  await expect(row).toBeVisible();
  await row.hover();

  const hoverChrome = await row.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      backdrop: style.backdropFilter || style.webkitBackdropFilter,
      afterContent: getComputedStyle(element, "::after").content,
    };
  });
  expect(hoverChrome.backdrop, JSON.stringify(hoverChrome)).toBe("none");
  expect(hoverChrome.afterContent === "none" || hoverChrome.afterContent === "").toBeTruthy();
});

/** What in a conversation row still filters its backdrop, and the fill and edge its first face is drawn with. */
function rowGlass(row: Locator) {
  return row.evaluate((element) => {
    const face = getComputedStyle(element.querySelector(".identity-avatar-face")!);
    return {
      filtering: [element, ...Array.from(element.querySelectorAll("*"))]
        .filter((node) => getComputedStyle(node).backdropFilter !== "none")
        .map((node) => node.className.toString().split(" ").slice(0, 3).join(".")),
      fill: face.backgroundColor,
      edge: face.boxShadow,
    };
  });
}

test("nothing in a conversation row filters the paper behind it, on a phone as on the desktop", async ({ page }, testInfo) => {
  // Five working Agents and two attention items: the row carries three faces, a +2, their status dots and a count.
  const crowded = { ...E2E_CHANNEL, id: "channel-crowded", name: "crowded", messageCount: 5, historyHeadSequence: 5, readSequence: 3,
    attention: { channelId: "channel-crowded", unreadAttentionCount: 2, lastMessageId: "crowded-mention", lastMessageSequence: 5,
      primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: E2E_CHANNEL.updatedAt },
    memberPresence: { "agent:codex": { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", label: "Codex", status: "busy", instances: [1, 2, 3, 4, 5].map((ordinal) => ({
      id: `instance-codex-${ordinal}`, channelInstanceId: String(ordinal), label: `Codex:${ordinal}`, channelId: "channel-crowded",
      status: "busy", connectedAt: E2E_CHANNEL.updatedAt, lastSeenAt: E2E_CHANNEL.updatedAt, activity: "Working",
    })) } } };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, crowded] });
  for (const layout of ["phone", "desktop"] as const) {
    await page.setViewportSize((layout === "phone" ? E2E_MOBILE_CONTEXT : E2E_DESKTOP_CONTEXT).viewport);
    await page.goto("/app/personal-sspaceperso/channels", { waitUntil: "domcontentloaded" });
    const rowOf = (id: string) => page.locator(`:is([data-channel-row-id="${id}"], [data-mobile-channel-row-id="${id}"]):visible`);
    const row = rowOf(crowded.id);
    await expect(row.locator(".identity-avatar-face")).toHaveCount(3);
    await expect(row.locator(".app-channel-presence-overflow")).toHaveText("+2");
    await expect(row.locator(".app-count-pill-value")).toHaveText("2");
    // Faces on paper rows keep an opaque fill with zero backdrop filters; desktop rows keep a 1px inset ring.
    const atRest = await rowGlass(row);
    expect(atRest.filtering).toEqual([]);
    expect(atRest.fill).not.toBe("rgba(0, 0, 0, 0)");
    expect(atRest.edge === "none").toBe(layout === "phone");
    await testInfo.attach(`${layout}-crowded-row`, { body: await row.screenshot(), contentType: "image/png" });

    // Under the pointer, under the keyboard and once opened, the row is paper still.
    await row.hover();
    expect((await rowGlass(row)).filtering).toEqual([]);
    await row.focus();
    expect((await rowGlass(row)).filtering).toEqual([]);
    if (layout === "phone") continue;
    await row.click();
    await expect(row).toHaveClass(/app-channel-row-active/);
    expect((await rowGlass(row)).filtering).toEqual([]);
    // Left again, it is drawn as it was.
    await rowOf(E2E_CHANNEL.id).click();
    await expect(row).not.toHaveClass(/app-channel-row-active/);
    await page.mouse.move(E2E_DESKTOP_CONTEXT.viewport.width - 40, E2E_DESKTOP_CONTEXT.viewport.height / 2);
    await expect.poll(() => rowGlass(row)).toEqual(atRest);
    // Glass on wood is another matter: the reader's own face on the rail still bends the grain behind it.
    expect(await page.locator(".app-rail .app-rail-user-avatar .identity-avatar-face")
      .evaluate((face) => getComputedStyle(face).backdropFilter)).toContain("blur(");
  }
});

test("hovered and selected rows take the conversation's paper, a shade off the list", async ({ page }) => {
  const other = { ...E2E_CHANNEL, id: "channel-other", name: "other" };
  await openGeneralChannelWithHistory(page, E2E_CHANNEL, [], [other]);
  const selected = page.locator(`[data-channel-row-id="${E2E_CHANNEL.id}"]`);
  const hovered = page.locator(`[data-channel-row-id="${other.id}"]`);
  await expect(selected).toHaveClass(/app-channel-row-active/);
  const background = (selector: string) =>
    page.locator(selector).first().evaluate((element) => getComputedStyle(element).backgroundColor);
  const rowTone = (row: typeof selected) => row.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, shadow: style.boxShadow };
  });

  const paper = await background(".app-workspace-panel");
  const list = await background(".app-workspace-panel > .app-sidebar");
  expect(list).not.toBe(paper);
  expect((await rowTone(hovered)).background).toBe("rgba(0, 0, 0, 0)");
  await hovered.hover();
  await expect.poll(() => rowTone(hovered)).toEqual({ background: paper, shadow: "none" });
  expect(await rowTone(selected)).toEqual({ background: paper, shadow: "none" });
});

test("the desktop column unifies Flow above Memory with no legacy Channels accordion", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const list = page.locator('.app-sidebar .app-sidebar-pane-body');
  const firstRow = list.locator("[data-channel-row-id]").first();
  await expect(firstRow).toBeVisible();
  const flowHeader = page.locator(".app-sidebar").getByTestId("flow-section-header");
  const memoryHeader = page.locator(".app-sidebar").getByTestId("memory-section-header");
  await expect(flowHeader).toContainText("Flow");
  await expect(memoryHeader).toContainText("Memory");
  await expect(page.locator(".app-sidebar button[aria-expanded]").filter({ hasText: "Channels" })).toHaveCount(0);
  const [flowBox, rowBox, memoryBox] = await Promise.all([
    flowHeader.boundingBox(),
    firstRow.boundingBox(),
    memoryHeader.boundingBox(),
  ]);
  expect(Math.abs(flowBox!.y + flowBox!.height - rowBox!.y), "Flow band sits flush on its first row").toBeLessThanOrEqual(0.5);
  expect(Math.abs(rowBox!.y + rowBox!.height - memoryBox!.y), "last Flow row meets the Memory band with no wood gutter").toBeLessThanOrEqual(0.5);
});

function visibleChannelRowIds(page: Page) {
  const channelRows = page.locator("[data-channel-row-id]:visible");
  return () => channelRows.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-channel-row-id")));
}

test("the Channel list is flat and ordered by activity", async ({ page }) => {
  const rootOld = { ...E2E_CHANNEL, id: "channel-root-old", name: "root-old", updatedAt: "2026-07-01T08:00:00.000Z" };
  const childNewest = { ...E2E_CHANNEL, id: "channel-child-newest", name: "child-newest",
    updatedAt: "2026-07-01T12:00:00.000Z" };
  const rootMiddle = { ...E2E_CHANNEL, id: "channel-root-middle", name: "root-middle",
    updatedAt: "2026-07-01T10:00:00.000Z" };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [rootOld, childNewest, rootMiddle] });
  await expect.poll(visibleChannelRowIds(page)).toEqual([childNewest.id, rootMiddle.id, rootOld.id]);
  await expect(page.getByRole("group", { name: "Channel views" })).toHaveCount(0);
});

test("the list adds a newly committed conversation from the Space catalog revision frame", async ({ page }) => {
  const thread = {
    ...E2E_CHANNEL,
    id: "channel-flat-new-thread",
    name: "flat-new-thread",
    updatedAt: "2026-07-01T00:01:00.000Z",
  };
  let publishCatalogChange: (() => void) | undefined;
  await page.routeWebSocket("**/ws/humans*", (socket) => {
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as { type?: string; requestId?: string };
      if (message.type !== "human_connect") return;
      socket.send(JSON.stringify({
        type: "human_connected",
        requestId: message.requestId,
        user: { id: "e2e-user", email: "e2e@xmatrix.test", name: "E2E Tester" },
      }));
      publishCatalogChange = () => socket.send(JSON.stringify({
        type: "space_channel_catalog_changed",
        spaceId: E2E_SPACE.id,
        revision: 2,
      }));
    });
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const pageResponse = (revision: number, channels: typeof E2E_CHANNEL[]) => ({
    protocolVersion: 1,
    catalogRevision: revision,
    rows: channels.map((channel) => ({
      channel,
      ownActivityAt: channel.updatedAt,
      hasChildren: channel.id === E2E_CHANNEL.id && revision > 1,
    })),
    nextCursor: null,
    counts: { active: channels.length, archive: 0, unread: 0, mentions: 0 },
  });
  const catalogPattern = /\/api\/xmatrix\/channels\/page\?.*view=flat/u;
  await fixtureJson(page, "flat-catalog-revision", catalogPattern, pageResponse(1, [E2E_CHANNEL]));
  await page.goto(`/app/${E2E_SPACE.id}/channels/${E2E_CHANNEL.name}--${E2E_CHANNEL.id}`, {
    waitUntil: "domcontentloaded",
  });

  await expect(page.locator(`[data-channel-row-id="${E2E_CHANNEL.id}"]`)).toBeVisible();
  // Extra initial reads must not manufacture a catalog revision before its commit.
  const reads = (await fixtureRequests(page, "flat-catalog-revision")).length;
  await page.evaluate(spaceId => window.dispatchEvent(new CustomEvent(
    "xmatrix:channel-catalog-change", { detail: { spaceId, kind: "structure" } },
  )), E2E_SPACE.id);
  await expect.poll(async () => (await fixtureRequests(page, "flat-catalog-revision")).length).toBeGreaterThan(reads);
  await expect(page.locator(`[data-channel-row-id="${thread.id}"]`)).toHaveCount(0);
  await expect.poll(() => Boolean(publishCatalogChange)).toBe(true);
  await fixtureJson(page, "flat-catalog-revision", catalogPattern, pageResponse(2, [thread, E2E_CHANNEL]));
  publishCatalogChange!();
  await expect(page.locator(`[data-channel-row-id="${thread.id}"]`)).toBeVisible();
});

test("the list loads its next page into the same list", async ({ page }) => {
  const older = { ...E2E_CHANNEL, id: "channel-older", name: "older", updatedAt: "2026-06-01T00:00:00.000Z" };
  const pageResponse = (channels: typeof E2E_CHANNEL[], nextCursor: string | null) => ({
    protocolVersion: 1, catalogRevision: 1,
    rows: channels.map((channel) => ({ channel, ownActivityAt: channel.updatedAt })),
    nextCursor, counts: { active: 2, unread: 0, mentions: 0 },
  });
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureRule(page, {
    id: "flat-first", pattern: /\/api\/xmatrix\/channels\/page\?(?!.*cursor=).*view=flat/u,
    responder: { kind: "static", json: pageResponse([E2E_CHANNEL], "cursor-2") },
  });
  await fixtureRule(page, {
    id: "flat-next", pattern: /\/api\/xmatrix\/channels\/page\?.*cursor=cursor-2/u,
    responder: { kind: "static", json: pageResponse([older], null) },
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(visibleChannelRowIds(page)).toEqual([E2E_CHANNEL.id, older.id]);
});

test("a message for a conversation the list has not paged in brings its row with the message, counted unread", async ({ page }) => {
  // The reader has read all forty messages of both; neither is on the list's page.
  const far = { ...E2E_CHANNEL, id: "channel-far", name: "far", updatedAt: "2026-06-01T00:00:00.000Z",
    messageCount: 40, historyHeadSequence: 40, readSequence: 40 };
  const shown = { ...far, id: "channel-shown", name: "shown" };
  let send: ((frame: unknown) => void) | undefined;
  await routeHumanSocket(page, (frame, reply) => { if (frame.type === "human_connect") send = reply; });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, far, shown] });
  await fixtureRule(page, {
    id: "flat-open-only", pattern: /\/api\/xmatrix\/channels\/page\?.*view=flat/u,
    responder: { kind: "static", json: { protocolVersion: 1, catalogRevision: 1, nextCursor: null,
      rows: [{ channel: E2E_CHANNEL, ownActivityAt: E2E_CHANNEL.updatedAt }], counts: { active: 3, unread: 0, mentions: 0 } } },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect.poll(visibleChannelRowIds(page)).toEqual([E2E_CHANNEL.id]);
  await expect.poll(() => Boolean(send)).toBe(true);
  // This fixture keeps the paged snapshot fixed to exercise message promotion,
  // not a reconnect reread. Finish startup's refresh window before arrivals.
  await page.clock.install();
  await page.clock.runFor(1_000);
  const message = (channelId: string, sequence: number, body: string, unreadAttentionCount?: number) => ({
    type: "channel_message_received",
    message: {
      messageId: `${channelId}-${sequence}`, channelId, sequence, body, sentAt: new Date().toISOString(),
      reactions: [], annotations: [], attachments: [],
      from: { kind: "agent", label: "Codex", userId: "e2e-user", email: "codex@xmatrix.test", identityId: "agent:codex",
        instanceId: "instance-codex-1", channelInstanceId: "1", instanceLabel: "Codex:1" },
    },
    ...(unreadAttentionCount !== undefined ? {
      notification: {
        reason: "mention",
        attention: {
          channelId, unreadAttentionCount, lastMessageId: `${channelId}-${sequence}`, lastMessageSequence: sequence,
          primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: new Date().toISOString(),
        },
      },
    } : {}),
  });

  // Two messages arrive before the Hub has answered who the Channel is. Its
  // answer is older than both: the row promotes to the top with the second message.
  send!(message(far.id, 41, "first of two"));
  send!(message(far.id, 42, "second of two"));
  const farRow = page.locator(`[data-channel-row-id="${far.id}"]`);
  await expect(farRow).toContainText("second of two");
  await expect(farRow.locator(".app-count-pill-value")).toHaveCount(0);
  await expect.poll(visibleChannelRowIds(page)).toEqual([far.id, E2E_CHANNEL.id]);

  // A shared presence frame shows the other Channel first, without the
  // reader's read state. Its message promotes it above `far` without a
  // bogus 41-unread badge, and a subsequent mention attention surfaces its pill.
  send!({ type: "channel_updated",
    channel: Object.fromEntries(Object.entries(shown).filter(([field]) => field !== "readSequence")) });
  send!(message(shown.id, 41, "after the shared frame"));
  const shownRow = page.locator(`[data-channel-row-id="${shown.id}"]`);
  await expect(shownRow).toContainText("after the shared frame");
  await expect(shownRow.locator(".app-count-pill-value")).toHaveCount(0);
  await expect.poll(visibleChannelRowIds(page)).toEqual([shown.id, far.id, E2E_CHANNEL.id]);
  send!(message(shown.id, 42, "needs attention", 1));
  await expect(shownRow.locator(".app-count-pill-value")).toHaveText("1");
});

test("pinned conversations sit above unpinned conversations in unified Flow", async ({ page }) => {
  const pinned = { ...E2E_CHANNEL, id: "channel-pinned", name: "launch-plan" };
  const other = { ...E2E_CHANNEL, id: "channel-other", name: "random" };
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [pinned, other],
    channelViewPreference: { pinnedChannelIds: [pinned.id] },
  });
  const sidebar = page.locator(".app-workspace-panel > .app-sidebar");
  const pinnedRow = sidebar.locator(`[data-channel-row-id="${pinned.id}"]`);
  const otherRow = sidebar.locator(`[data-channel-row-id="${other.id}"]`);
  await expect(pinnedRow).toBeVisible();
  const order = await sidebar.locator("[data-channel-row-id]").evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLElement).dataset.channelRowId));
  expect(order).toEqual([pinned.id, other.id]);
  // Unified desktop keeps pinned Flows clearly marked with a gutter pin mark, a visible
  // Pinned pill, and an inset boundary hairline before unpinned Flows.
  await expect(pinnedRow).toHaveAttribute("data-pinned", "true");
  await expect(pinnedRow).toHaveAttribute("data-pinned-boundary", "true");
  await expect(pinnedRow.locator('[data-channel-pin-mark="true"]')).toBeVisible();
  await expect(pinnedRow.locator('[data-channel-pin-divider="true"]')).toBeVisible();
  await expect(pinnedRow.getByText("Pinned", { exact: true })).toBeVisible();
  await expect(otherRow).not.toHaveAttribute("data-pinned", "true");
  await expect(otherRow.locator('[data-channel-pin-divider="true"]')).toHaveCount(0);
});

test("a conversation waiting on the reader sits above pins with Needs you status", async ({ page }) => {
  const pinned = { ...E2E_CHANNEL, id: "channel-pinned", name: "launch-plan" };
  const other = { ...E2E_CHANNEL, id: "channel-other", name: "random" };
  // Pinned too: a conversation is listed once, where it waits on the reader.
  const waiting = {
    ...E2E_CHANNEL, id: "channel-waiting", name: "design", messageCount: 5, historyHeadSequence: 5, readSequence: 0,
    attention: {
      channelId: "channel-waiting", unreadAttentionCount: 1, lastMessageId: "waiting-mention", lastMessageSequence: 3,
      primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: pinned.updatedAt,
      lastMessage: { messageId: "waiting-mention", from: { kind: "agent", label: "claude:3" },
        bodyPreview: "which one ships?", sentAt: pinned.updatedAt },
    },
    // Something else was said since; the row still says who waits and on what.
    lastMessage: { messageId: "waiting-later", from: { kind: "user", label: "Alex" }, bodyPreview: "unrelated chatter",
      sentAt: pinned.updatedAt },
  };
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [pinned, other, waiting],
    channelViewPreference: { pinnedChannelIds: [pinned.id, waiting.id] },
  });
  const sidebar = page.locator(".app-workspace-panel > .app-sidebar");
  await expect(sidebar.locator(`[data-channel-row-id="${waiting.id}"]`)).toBeVisible();
  const order = await sidebar.locator("[data-channel-row-id]").evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLElement).dataset.channelRowId));
  expect(order).toEqual([waiting.id, pinned.id, other.id]);
  const row = sidebar.locator(`[data-channel-row-id="${waiting.id}"]`);
  await expect(row).toHaveAttribute("data-waiting", "true");
  await expect(row.getByText("Needs you", { exact: true })).toBeVisible();
  await expect(row.locator(".app-channel-row-preview")).toContainText(/待处理 1 项|claude:3: which one ships\?/u);

  // Done says the reader has dealt with it: the Hub clears what waited, and the row leaves Needs you.
  await fixtureJson(page, "channel-done", "**/api/xmatrix/channels/channel-waiting/read", { ok: true, readSequence: 5 });
  await row.hover();
  await row.getByRole("button", { name: "Done with #design" }).click();
  await expect.poll(() => fixtureRequestBodies(page, "channel-done")).toEqual([{ sequence: 5, responded: true }]);
  await expect(sidebar.getByText("Needs you", { exact: true })).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Done with #design" })).toHaveCount(0);
});

test("clicking inline Done on a waiting message in the conversation clears Needs you", async ({ page }) => {
  const waiting = {
    ...E2E_CHANNEL,
    id: "channel-norn-stopped",
    name: "ops · stability",
    mode: "open",
    joined: true,
    updatedAt: "2026-04-01T10:00:00.000Z",
    messageCount: 2,
    historyHeadSequence: 2,
    readSequence: 2,
    attention: {
      channelId: "channel-norn-stopped",
      unreadAttentionCount: 1,
      lastMessageId: "norn-end:norn-page:run-2",
      lastMessageSequence: 2,
      primaryTriggerKind: "mention",
      triggerKinds: ["mention"],
      updatedAt: "2026-04-01T10:00:00.000Z",
      lastMessage: {
        messageId: "norn-end:norn-page:run-2",
        from: { kind: "system", label: "xMatrix" },
        bodyPreview: "@Daniel This stopped before it was finished",
        sentAt: "2026-04-01T10:00:00.000Z",
      },
    },
  };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [waiting],
  });
  await fixtureJson(page, "norn-stopped-history", `**/api/xmatrix/channels/${waiting.id}/history**`, {
    messages: [
      {
        messageId: "norn-page:run-2",
        channelId: waiting.id,
        sequence: 1,
        body: "Run 2.",
        sentAt: "2026-04-01T09:59:00.000Z",
        from: { kind: "system", label: "xMatrix", userId: "xmatrix", email: "" },
      },
      {
        messageId: "norn-end:norn-page:run-2",
        channelId: waiting.id,
        sequence: 2,
        body: "@Daniel This stopped before it was finished: the program stopped.",
        sentAt: "2026-04-01T10:00:00.000Z",
        from: { kind: "system", label: "xMatrix", userId: "xmatrix", email: "" },
      },
    ],
    hasMore: false,
  });
  await fixtureRule(page, {
    id: "inline-done",
    pattern: `**/api/xmatrix/channels/${waiting.id}/read`,
    method: "POST",
    responder: { kind: "channelRead", attention: waiting.attention },
  });
  await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/channels/${encodeURIComponent(`${waiting.name}--${waiting.id}`)}`,
    { waitUntil: "domcontentloaded" });
  const sidebar = page.locator(".app-workspace-panel > .app-sidebar");
  await expect(sidebar.getByText("Needs you", { exact: true })).toBeVisible();
  const inlineBar = page.getByTestId("message-needs-you-bar");
  await expect(inlineBar).toBeVisible();
  await inlineBar.getByRole("button", { name: "Mark done" }).click();
  await expect.poll(async () => (await fixtureRequestBodies(page, "inline-done"))
    .filter((body) => body.responded === true)).toEqual([{ sequence: 2, responded: true }]);
  await expect(inlineBar).toHaveCount(0);
  await expect(sidebar.getByText("Needs you", { exact: true })).toHaveCount(0);
});

for (const [device, context] of [["desktop", E2E_DESKTOP_CONTEXT], ["mobile", E2E_MOBILE_CONTEXT]] as const) {
  test.describe(`Inline Done paper style on ${device}`, () => {
    test.use(context);
    test("renders Done as a flat borderless paper button without glass pill or drop shadow", async ({ page }) => {
      const waiting = {
        ...E2E_CHANNEL,
        id: "channel-norn-stopped-paper",
        name: "ops · stability",
        mode: "open",
        joined: true,
        updatedAt: "2026-04-01T10:00:00.000Z",
        messageCount: 1,
        historyHeadSequence: 1,
        readSequence: 1,
        attention: {
          channelId: "channel-norn-stopped-paper",
          unreadAttentionCount: 1,
          lastMessageId: "norn-end:norn-page:run-3",
          lastMessageSequence: 1,
          primaryTriggerKind: "mention",
          triggerKinds: ["mention"],
          updatedAt: "2026-04-01T10:00:00.000Z",
          lastMessage: {
            messageId: "norn-end:norn-page:run-3",
            from: { kind: "system", label: "xMatrix" },
            bodyPreview: "@Daniel This stopped before it was finished",
            sentAt: "2026-04-01T10:00:00.000Z",
          },
        },
      };
      await installWorkspaceStubs(page, {
        spaces: [E2E_SPACE],
        channels: [waiting],
      });
      // Keep passive read-sync from clearing Needs you while we inspect the button's rest and hover styles.
      await fixtureJson(page, "passive-read", `**/api/xmatrix/channels/${waiting.id}/read`, {
        ok: true,
        readSequence: 1,
        attention: waiting.attention,
      });
      await fixtureJson(page, "norn-stopped-paper-history", `**/api/xmatrix/channels/${waiting.id}/history**`, {
        messages: [
          {
            messageId: "norn-end:norn-page:run-3",
            channelId: waiting.id,
            sequence: 1,
            body: "**状态（2026-12-10T00:32Z）**：今日建议已交；选择卡拍板（原生发 / 审批卡 / 换角度 / 跳过）。",
            sentAt: "2026-04-01T10:00:00.000Z",
            from: { kind: "system", label: "xMatrix", userId: "xmatrix", email: "" },
          },
        ],
        hasMore: false,
      });
      await page.goto(`/app/${encodeURIComponent(E2E_SPACE.id)}/channels/${encodeURIComponent(`${waiting.name}--${waiting.id}`)}`,
        { waitUntil: "domcontentloaded" });
      const inlineBar = page.getByTestId("message-needs-you-bar");
      await expect(inlineBar).toBeVisible();
      const doneButton = inlineBar.getByRole("button", { name: "Mark done" });
      const restStyle = await doneButton.evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          boxShadow: s.boxShadow,
          backdropFilter: s.backdropFilter,
          borderTopLeftRadius: parseFloat(s.borderTopLeftRadius),
          borderTopWidth: parseFloat(s.borderTopWidth),
          backgroundColor: s.backgroundColor,
        };
      });
      expect(restStyle.boxShadow).toBe("none");
      expect(restStyle.backdropFilter).toBe("none");
      expect(restStyle.borderTopLeftRadius).toBeLessThanOrEqual(8);
      expect(restStyle.borderTopWidth).toBe(0);
      expect(restStyle.backgroundColor).not.toMatch(/rgba?\(255,\s*255,\s*255/u);
      if (device === "desktop") {
        await doneButton.hover();
        await expect.poll(async () => doneButton.evaluate((el) => getComputedStyle(el).backgroundColor))
          .not.toBe(restStyle.backgroundColor);
        const hoverStyle = await doneButton.evaluate((el) => {
          const s = getComputedStyle(el);
          return {
            boxShadow: s.boxShadow,
            backdropFilter: s.backdropFilter,
            transform: s.transform,
          };
        });
        expect(hoverStyle.boxShadow).toBe("none");
        expect(hoverStyle.backdropFilter).toBe("none");
        expect(hoverStyle.transform).toBe("none");
      }
    });
  });
}

/* Mark all done asks with its own second tap, not window.confirm: the iOS
   shell's web view answered that with false and showed nothing, so on a phone
   the action never ran. The page here answers window.confirm the same way. */
for (const [device, context] of [["desktop", E2E_DESKTOP_CONTEXT], ["mobile", E2E_MOBILE_CONTEXT]] as const) {
  test.describe(`Mark all done on ${device}`, () => {
    test.use(context);
    test("a second tap clears every conversation under Needs you", async ({ page }) => {
      const waitingOn = (id: string, name: string) => ({
        ...E2E_CHANNEL, id, name, messageCount: 4, historyHeadSequence: 4, readSequence: 0,
        attention: {
          channelId: id, unreadAttentionCount: 1, lastMessageId: `${id}-mention`, lastMessageSequence: 4,
          primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: E2E_CHANNEL.updatedAt,
        },
      });
      const first = waitingOn("channel-waiting-a", "design");
      const second = waitingOn("channel-waiting-b", "launch");
      const other = { ...E2E_CHANNEL, id: "channel-other", name: "random" };
      await page.addInitScript(() => { window.confirm = () => false; });
      await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [first, second, other] });
      await fixtureJson(page, "done-a", `**/api/xmatrix/channels/${first.id}/read`, { ok: true, readSequence: 4 });
      await fixtureJson(page, "done-b", `**/api/xmatrix/channels/${second.id}/read`, { ok: true, readSequence: 4 });
      const list = device === "desktop"
        ? page.locator(".app-workspace-panel > .app-sidebar")
        : page.locator(".app-mobile-chat-list");
      if (device === "desktop") {
        await expect(list.locator('[data-waiting="true"]')).toHaveCount(2);
      } else {
        await expect(list.getByText("Needs you2")).toBeVisible();
      }

      await list.getByRole("button", { name: "Mark all done" }).click();
      const confirm = list.getByRole("button", { name: "Mark 2 done?" });
      await expect(confirm).toBeVisible();
      expect(await fixtureRequestBodies(page, "done-a")).toEqual([]);

      await confirm.click();
      await expect.poll(() => fixtureRequestBodies(page, "done-a")).toEqual([{ sequence: 4, responded: true }]);
      await expect.poll(() => fixtureRequestBodies(page, "done-b")).toEqual([{ sequence: 4, responded: true }]);
      await expect(list.getByText("Needs you", { exact: true })).toHaveCount(0);
      await expect(list.getByRole("button", { name: /^Mark/ })).toHaveCount(0);
    });
  });
}

/* The account under an open shell can change without a navigation: a session
   read on focus brings whoever the browser is signed in as now. A Done one
   session asked and the Hub answers in another writes nothing in that one. */
for (const accounts of [["e2e-user", "other-reader"], ["e2e-user", "other-reader", "e2e-user"]]) {
  const change = accounts.length === 2 ? "another account signed in" : "another account came and went";
  test(`a Done answered after ${change} leaves the list as that session reads it`, async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true;
    });
    const asked = { ...E2E_CHANNEL, id: "channel-asked", name: "review", messageCount: 9, historyHeadSequence: 9,
      readSequence: 6, attention: { channelId: "channel-asked", unreadAttentionCount: 2, lastMessageSequence: 8,
        primaryTriggerKind: "mention", triggerKinds: ["mention"], updatedAt: E2E_CHANNEL.updatedAt } };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [asked] });
    // Due for renewal, so every focus reads the session again.
    const signIn = (step: number) => fixtureJson(page, `auth-session-${step}`, "**/api/auth/get-session**", {
      user: { id: accounts[step], email: `${accounts[step]}@xmatrix.test`, name: accounts[step] },
      session: { token: `session-${step}`, expiresAt: new Date(Date.now() + 60_000).toISOString() },
    }, { headers: { "set-auth-jwt": "test-jwt" } });
    await signIn(0);
    await page.goto(`/app/${asked.spaceId}/channels/${asked.name}--${asked.id}`, { waitUntil: "domcontentloaded" });
    const sidebar = page.locator(".app-workspace-panel > .app-sidebar");
    const waitsOnReader = sidebar.getByText("Needs you", { exact: true });
    await expect(waitsOnReader).toBeVisible();

    // The Hub holds its answer to the first session's Done.
    await fixtureRule(page, { id: "asked-done", pattern: "**/api/xmatrix/channels/channel-asked/read",
      responder: { kind: "deferred", json: { ok: true, readSequence: 9 } } });
    const row = sidebar.locator(`[data-channel-row-id="${asked.id}"]`);
    await row.hover();
    await row.getByRole("button", { name: "Done with #review" }).click();
    await expect.poll(async () => (await fixtureRequests(page, "asked-done")).length).toBe(1);
    for (let step = 1; step < accounts.length; step += 1) {
      const listReads = (await fixtureRequests(page, "channel-catalog")).length;
      await signIn(step);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      // The shell starts over for the session and reads its list again.
      await expect.poll(async () => (await fixtureRequests(page, "channel-catalog")).length).toBeGreaterThan(listReads);
      await expect(waitsOnReader).toBeVisible();
    }

    await releaseFixture(page, "asked-done");
    // The answer has landed once the page has painted twice after it.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(waitsOnReader).toBeVisible();
    await expect(row).toBeVisible();
  });
}

for (const changedAccount of [false, true]) test(`unpinning the last conversation removes Pinned and saves an empty list (${changedAccount ? "after changing accounts" : "after first sign-in"})`, async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__xmatrixDisableMockAuth = true; });
  const signIn = (id: string, delayMs = 0) => fixtureJson(page, `unpin-session-${id}`, "**/api/auth/get-session**", {
    user: { id, email: `${id}@xmatrix.test`, name: id },
    session: { token: `session-${id}`, expiresAt: new Date(Date.now() + 60_000).toISOString() },
  }, { delayMs, headers: { "set-auth-jwt": "test-jwt" } });
  const pinned = { ...E2E_CHANNEL, id: "channel-pinned", name: "launch-plan",
    updatedAt: "2026-07-01T08:00:00.000Z" };
  const other = { ...E2E_CHANNEL, id: "channel-other", name: "random",
    updatedAt: "2026-07-01T12:00:00.000Z" };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE], channels: [pinned, other],
    channelViewPreference: { pinnedChannelIds: [pinned.id] },
  });
  await signIn("e2e-user", 200);
  await page.goto(`/app/${pinned.spaceId}/channels/${pinned.name}--${pinned.id}`, { waitUntil: "domcontentloaded" });
  const sidebar = page.locator(".app-workspace-panel > .app-sidebar");
  await expect(sidebar.getByRole("button", { name: "Unpin #launch-plan", exact: true })).toBeVisible();
  if (changedAccount) {
    const reads = (await fixtureRequests(page, "channel-view-preference")).length;
    await signIn("other-reader");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect.poll(async () => (await fixtureRequests(page, "channel-view-preference")).length).toBeGreaterThan(reads);
  }
  await sidebar.getByRole("button", { name: "Unpin #launch-plan", exact: true }).click();
  await expect(sidebar.getByText("Pinned", { exact: true })).toHaveCount(0);
  await expect.poll(visibleChannelRowIds(page)).toEqual([other.id, pinned.id]);
  await expect(sidebar.getByRole("button", { name: "Pin #launch-plan", exact: true })).toHaveCount(1);
  await expect.poll(() => page.evaluate(async (spaceId) => {
    const response = await fetch(`/api/xmatrix/spaces/${spaceId}/channel-view-preference`);
    return (await response.json()).pinnedChannelIds;
  }, E2E_SPACE.id)).toEqual([]);
});

test("unpin while a pin is saving keeps the person's last choice", async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const sidebar = page.locator(".app-workspace-panel > .app-sidebar");
  await expect(sidebar.getByRole("button", { name: "Pin #general", exact: true })).toHaveCount(1);
  await page.evaluate(() => {
    const original = window.fetch;
    let release: () => void;
    let releaseUnpin: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const unpinGate = new Promise<void>((resolve) => { releaseUnpin = resolve; });
    const control = { started: false, unpinStarted: false,
      release: () => release(), releaseUnpin: () => releaseUnpin() };
    Object.assign(window, { pinSaveControl: control });
    window.fetch = async (url, init) => {
      if (!control.started && init?.method === "PATCH" && String(url).endsWith("/channel-view-preference")) {
        control.started = true;
        await gate;
      } else if (!control.unpinStarted && init?.method === "PATCH" && String(url).endsWith("/channel-view-preference")) {
        control.unpinStarted = true;
        await unpinGate;
      }
      return original(url, init);
    };
  });
  await sidebar.getByRole("button", { name: "Pin #general", exact: true }).click({ force: true });
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & { pinSaveControl: { started: boolean } }).pinSaveControl.started)).toBe(true);
  await sidebar.getByRole("button", { name: "Unpin #general", exact: true }).click();
  await expect(sidebar.getByText("Pinned", { exact: true })).toHaveCount(0);
  // The old request returns after the person has already undone it.
  await page.evaluate(() =>
    (window as typeof window & { pinSaveControl: { release: () => void } }).pinSaveControl.release());
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & { pinSaveControl: { unpinStarted: boolean } }).pinSaveControl.unpinStarted)).toBe(true);
  await expect(sidebar.getByText("Pinned", { exact: true })).toHaveCount(0);
  await page.evaluate(() =>
    (window as typeof window & { pinSaveControl: { releaseUnpin: () => void } }).pinSaveControl.releaseUnpin());
  await expect.poll(() => page.evaluate(async (spaceId) => {
    const response = await fetch(`/api/xmatrix/spaces/${spaceId}/channel-view-preference`);
    const preference = await response.json();
    return { version: preference.version, pins: preference.pinnedChannelIds };
  }, E2E_SPACE.id)).toEqual({ version: 3, pins: [] });
  await expect(sidebar.getByText("Pinned", { exact: true })).toHaveCount(0);
});
