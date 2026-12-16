import { expect, test, type Page } from "./fixtures";
import { paintedTimelineFrames, recordPaintedTimelineFrames } from "./painted-timeline-frames";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  fixtureRequests, fixtureRule, installWorkspaceStubs, routeHumanSocket,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, trace: "off" });

const OPEN_DELAY_MS = 500;
const cases = ["warm", "partial", "cold"] as const;
const targets = cases.flatMap(kind => [1, 2].map(i => ({ kind, id: `channel-${kind}-${i}` })));

function tail({ id }: { id: string }) {
  return {
    channelId: id, hasMore: false, historyHeadSequence: 1, emptyMemoryContext: true,
    contentAuthority: { protocolVersion: 1, contentRevision: 1 },
    messages: [{ channelId: id, messageId: id, sequence: 1, from: E2E_USER_SENDER, sentAt: E2E_NOW, body: `Reading ${id}` }],
  };
}

async function switchTime(page: Page, id: string) {
  const row = `[data-channel-row-id="${id}"]`;
  const box = await page.locator(row).boundingBox();
  if (!box) throw new Error(`Missing sidebar row ${id}`);
  await recordPaintedTimelineFrames(page, row + ".app-channel-row-active");
  await page.evaluate(() => {
    window.addEventListener("pointerdown", () => performance.mark("switch-start"), { once: true, capture: true });
  });
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".app-message-timeline").getByText(`Reading ${id}`, { exact: true }).first()).toBeInViewport();
  const start = await page.evaluate(() => performance.getEntriesByName("switch-start").at(-1)!.startTime);
  const first = (await paintedTimelineFrames(page)).find(frame => frame.open && frame.tops[`message:${id}`] !== undefined);
  if (!first) throw new Error(`No painted message for ${id}`);
  return first.at - start;
}

// Keep the network delay fixed and outside the warm budgets. Every target is
// opened exactly once per workspace, so the cold sample cannot become a reopen.
test("sidebar click to visible message stays within the warm, partial and cold budgets", async ({ page }) => {
  test.setTimeout(150_000);
  const samples: Record<typeof cases[number], number[]> = { warm: [], partial: [], cold: [] };
  await routeHumanSocket(page);
  const channels = targets.map(({ id }, i) => ({
    ...E2E_CHANNEL, id, name: id, slug: id, messageCount: 1, historyHeadSequence: 1,
    lastMessageSequence: 1, contentAuthority: tail({ id }).contentAuthority,
    updatedAt: new Date(Date.parse(E2E_NOW) - (i + 1) * 60_000).toISOString(),
  }));
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, ...channels] });
  await fixtureRule(page, {
    id: "limited-batch", pattern: "**/api/xmatrix/channels/tails",
    responder: { kind: "sequence", responses: ["warm", "partial"].map(kind => ({
      json: { tails: targets.filter(target => target.kind === kind).map(tail) },
    })) },
  });
  for (const target of targets) {
    await fixtureRule(page, {
      id: target.id, pattern: "**/api/xmatrix/channels/open",
      responder: { kind: "static", forChannelId: target.id, delayMs: OPEN_DELAY_MS, json: { history: tail(target) } },
    });
  }
  const storage = await page.context().newCDPSession(page);
  for (let round = 0; round < 15; round++) {
    await page.mouse.move(900, 500);
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
    await expect.poll(async () => (await fixtureRequests(page, "limited-batch")).length).toBeGreaterThan(0);
    for (const { kind, id } of targets) {
      samples[kind].push(await switchTime(page, id));
    }
    const origin = new URL(page.url()).origin;
    await page.goto("about:blank");
    await storage.send("Storage.clearDataForOrigin", { origin, storageTypes: "indexeddb,local_storage" });
  }
  await storage.detach();
  for (const kind of cases) {
    const times = samples[kind].sort((a, b) => a - b);
    const p50 = times[Math.ceil(times.length * 0.5) - 1]!;
    const p95 = times[Math.ceil(times.length * 0.95) - 1]!;
    console.log("[channel-visible-ms]", JSON.stringify({ kind, count: times.length, p50, p95 }));
    if (kind === "cold") expect(p50).toBeGreaterThanOrEqual(OPEN_DELAY_MS);
    const network = kind === "cold" ? OPEN_DELAY_MS : 0;
    expect.soft(p50, kind).toBeLessThan(network + 120);
    expect.soft(p95, kind).toBeLessThan(network + 250);
  }
});
