import { expect, test } from "./fixtures";
import { fixtureRequestBodies, fixtureRequests, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import {
  conversationOpened,
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

import {
  buildChannelRow, buildSwitchBundle, buildSwitchMessages, clickAndAssertInstantSwitch,
  deferAllChannelReads, openWithPendingMemory, SWITCH_SLICE_TEXT,
} from "./memory-switch-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("multi-flow A -> B -> C -> A switch keeps A warm across live WS edits and paints with 0 network waits", async ({ page }) => {
  const socket = await routeHumanSocket(page);
  const chA = buildChannelRow(E2E_CHANNEL.id, "general", 0, 2, 5);
  const chB = buildChannelRow("channel-beta", "beta-room", 60_000, 0, 1);
  const chC = buildChannelRow("channel-gamma", "gamma-room", 120_000, 0, 1);
  const msgsA = buildSwitchMessages(chA.id, "Initial flow A patrol notes.");

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [chA, chB, chC] });
  await fixtureRule(page, {
    id: "open-a",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: {
      kind: "static",
      json: {
        history: {
          messages: msgsA,
          hasMore: false,
          historyHeadSequence: 2,
          contentAuthority: { protocolVersion: 1, contentRevision: 5 },
        },
        openBundle: buildSwitchBundle(chA.id),
      },
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(`[id="message:${chA.id}-m2"]`)).toBeVisible();
  await expect(page.getByText(SWITCH_SLICE_TEXT).first()).toBeVisible();
  await conversationOpened(page);
  await expect.poll(() => socket.connections()).toBeGreaterThan(0);

  // Switch A -> B -> C (with single-flow watcher, leaving B would have dropped A).
  await fixtureRule(page, {
    id: "open-empty",
    pattern: "**/api/xmatrix/channels/open",
    method: "POST",
    responder: { kind: "static", json: { history: { messages: [], hasMore: false, historyHeadSequence: 0 } } },
  });
  await page.locator('[data-channel-row-id="channel-beta"]').click();
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
  await page.locator('[data-channel-row-id="channel-gamma"]').click();
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();

  // Stay on C through two separate edits. The second arrives after the
  // first refresh and must not have to wait out a minute of throttling.
  const updatedBody = "Confirmed rev 7 notes synced while on gamma.";
  for (const revision of [6, 7]) {
    const contentAuthority = { protocolVersion: 1, contentRevision: revision };
    const id = `sync-a-rev${revision}-edits`;
    await fixtureRule(page, {
      id,
      pattern: `**/api/xmatrix/channels/${chA.id}/page-edits/query`,
      method: "POST",
      responder: { kind: "static", json: { contentAuthority, edits: buildSwitchBundle(chA.id).pageEdits.edits } },
    });
    socket.send({
      type: "channel_message_updated",
      channelId: chA.id,
      contentAuthority,
      message: {
        ...msgsA[1]!,
        entityVersion: revision - 4,
        body: revision === 7 ? updatedBody : "Intermediate rev 6 notes.",
        editedAt: new Date(Date.parse(E2E_NOW) + revision * 1_000).toISOString(),
      },
    });
    await expect.poll(async () => (await fixtureRequests(page, id)).length).toBe(1);
  }

  // Hold every read on A (simulating stalled US-VPN -> Singapore RTT) and click back to A.
  await deferAllChannelReads(page, chA.id);
  await clickAndAssertInstantSwitch(page, chA.id, updatedBody);
});

test("top sidebar Memory-rich Flow auto-completes openBundle after /api/channels/tails and switches with 0 click-time HTTP waits", async ({ page }) => {
  const { id, text } = await openWithPendingMemory(page);
  await releaseFixture(page, "open-bundle-b");
  await page.waitForTimeout(150);
  await deferAllChannelReads(page, id);
  await clickAndAssertInstantSwitch(page, id, text);
  expect((await fixtureRequests(page, "held-edits")).length).toBe(0);
  expect((await fixtureRequests(page, "held-pages")).length).toBe(0);
  await releaseFixture(page, "held-open");
});

test("a truncated warmup still prepares the next Flow before click without repeatedly reading omissions", async ({ page }) => {
  const active = buildChannelRow(E2E_CHANNEL.id, "general", 0, 0, 1);
  const candidates = ["first", "second", "missing"].map((name, i) =>
    buildChannelRow(`channel-${name}`, name, (i + 1) * 30_000, 1, 5));
  const [first, second, missing] = candidates;
  const tail = (channel: typeof active) => ({
    channelId: channel.id, historyHeadSequence: 1, contentAuthority: channel.contentAuthority,
    hasMore: false, emptyMemoryContext: true,
    messages: [{ channelId: channel.id, messageId: channel.name, sequence: 1,
      from: E2E_USER_SENDER, body: `Already loaded ${channel.name}`, sentAt: E2E_NOW }],
  });
  await routeHumanSocket(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [active, ...candidates] });
  await fixtureRule(page, {
    id: "partial", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "sequence", responses: [
      { json: { tails: [tail(first!)] } },
      { json: { tails: [tail(second!)] } },
    ] },
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("No messages yet.", { exact: true })).toBeVisible();
  const batches = async () => (await fixtureRequestBodies(page, "partial")).map(body => body.channelIds);
  const expected = [candidates.map(channel => channel.id), [second!.id, missing!.id]];
  await expect.poll(batches).toEqual(expected);
  await deferAllChannelReads(page, second!.id);
  await page.locator(`[data-channel-row-id="${second!.id}"]`).click();
  await expect(page.locator('[id="message:second"]')).toBeVisible();
  await conversationOpened(page);
  expect(await batches()).toEqual(expected);
  await releaseFixture(page, "held-open");
});
