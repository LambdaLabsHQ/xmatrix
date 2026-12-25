import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, fixtureJson, installWorkspaceStubs, openChannelDetails } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("machine load hover card dismisses reliably on leave, blur, cancel, focus-without-keyboard, and missed pointerleave", async ({ page }) => {
  const agent = {
    instanceId: "channel-general:1",
    channelInstanceId: "1",
    hostName: "worker-host",
    machineName: "worker-host",
    registration: { ownerUserId: "e2e-user", machineId: "machine:worker-host", harness: "codex" },
  };
  const channel = {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    memberPresence: {
      [agent.instanceId]: {
        kind: "agent",
        status: "busy",
        label: "codex",
        registration: agent.registration,
        instances: [{
          id: agent.instanceId,
          channelInstanceId: agent.channelInstanceId,
          label: "codex",
          status: "busy",
          hostName: agent.hostName,
          connectedAt: E2E_NOW,
          lastSeenAt: E2E_NOW,
        }],
      },
    },
  };
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channel],
    registrations: [{
      key: { spaceId: E2E_SPACE.id, ...agent.registration },
      displayName: "codex",
      machineName: agent.machineName,
      live: {
        machine: {
          online: true,
          resources: {
            observedAt: E2E_NOW,
            cpuUsagePercent: 91,
            memoryTotalBytes: 100,
            memoryAvailableBytes: 69,
            diskTotalBytes: 100,
            diskAvailableBytes: 18,
          },
        },
        running: [],
      },
    }],
    machineDaemons: [{
      id: "daemon-1",
      userId: "e2e-user",
      email: "e2e@xmatrix.test",
      name: "daemon-1",
      status: "online",
      machineId: "machine:worker-host",
      machineName: "worker-host",
      hostId: "worker-host",
      hostName: "worker-host",
      daemonVersion: "0.16.600",
      cliVersion: "0.16.600",
      connectedAt: E2E_NOW,
      lastSeenAt: new Date().toISOString(),
      metadata: { platform: "linux" },
    }],
  });
  await fixtureJson(page, "machine-link-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{
      messageId: "message-0",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: "Report",
      sentAt: E2E_NOW,
      from: {
        kind: "agent",
        identityId: `agent:${agent.instanceId}`,
        agentId: agent.instanceId,
        userId: agent.registration.ownerUserId,
        email: "",
        label: "codex",
        agentName: "codex",
        instanceId: agent.instanceId,
        channelInstanceId: agent.channelInstanceId,
        instanceLabel: "codex",
      },
    }],
    hasMore: false,
  });

  await page.goto(`/app/${E2E_SPACE.id}/channels/channel-general`);
  const rail = await openChannelDetails(page);
  await rail.locator("[data-rail-agent-details-trigger]").first().click();
  const popover = rail.locator("[data-rail-agent-popover]").first();
  const tag = popover.locator("[data-machine-load-tag]").first();
  const tip = page.locator("[data-machine-load-tip]");
  await expect(tag).toBeVisible();

  // 1. Tag -> interactive tip -> back onto tag keeps the tip open (no portal leave bug),
  //    then moving away from the tag closes it promptly.
  await tag.hover();
  await expect(tip).toBeVisible();
  const tagBox = (await tag.boundingBox())!;
  const tipBox = (await tip.boundingBox())!;
  await page.mouse.move(tipBox.x + tipBox.width / 2, tipBox.y + tipBox.height / 2, { steps: 5 });
  await page.waitForTimeout(220);
  await expect(tip).toBeVisible();
  await page.mouse.move(tagBox.x + tagBox.width / 2, tagBox.y + tagBox.height / 2, { steps: 5 });
  await page.waitForTimeout(220);
  await expect(tip).toBeVisible();
  await page.mouse.move(10, 10, { steps: 4 });
  await expect(tip).toHaveCount(0);

  // 2. Window blur (e.g. switching apps) dismisses the card immediately.
  await tag.hover();
  await expect(tip).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(tip).toHaveCount(0);

  // 3. pointercancel dismisses the card immediately.
  await page.mouse.move(10, 10);
  await tag.hover();
  await expect(tip).toBeVisible();
  await tag.dispatchEvent("pointercancel");
  await expect(tip).toHaveCount(0);

  // 4. Document mouseleave (pointer exits browser viewport) dismisses immediately.
  await page.mouse.move(10, 10);
  await tag.hover();
  await expect(tip).toBeVisible();
  await page.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseleave")));
  await expect(tip).toHaveCount(0);

  // 5. Simulated missed pointerleave: a document pointermove outside anchor/tip dismisses immediately.
  await page.mouse.move(10, 10);
  await tag.hover();
  await expect(tip).toBeVisible();
  await page.evaluate(() => {
    document.body.dispatchEvent(new PointerEvent("pointermove", {
      bubbles: true,
      clientX: 12,
      clientY: 12,
      pointerType: "mouse",
    }));
  });
  await expect(tip).toHaveCount(0);

  // 6. Programmatic / non-keyboard focus does not stick the card open while pointer is away.
  await page.mouse.move(10, 10);
  await page.evaluate(() => {
    const el = document.querySelector("[data-rail-agent-popover] [data-machine-load-tag]") as HTMLElement | null;
    el?.focus();
  });
  await expect(tip).toHaveCount(0);

  // 7. Touch pointerenter does not open a sticky hover card.
  await tag.dispatchEvent("pointerenter", { pointerType: "touch" });
  await expect(tip).toHaveCount(0);
});
