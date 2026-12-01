import { FIXTURE_AGENT_REGISTRATION, E2E_SPACE, fixtureJson, installWorkspaceStubs } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { type Page } from "@playwright/test";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_USER_SENDER,
  conversationOpened,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

/* With legacy bottom Agent Instance cards retired, the bottom dock renders
   only for Pending approvals and Space allowance notices. On both desktop and
   narrow viewports, Agent presence never creates a bottom overlay over the
   timeline tail; when a pending approval IS docked, the timeline pads to clear
   it and the approval dock yields cleanly to composer completion popups. */

test.use({ ...E2E_DESKTOP_CONTEXT, viewport: { height: 900, width: 1024 } });

const MESSAGE_COUNT = 30;

function agentPresence(agentCount: number) {
  const presence: Record<string, unknown> = {};
  for (let index = 0; index < agentCount; index += 1) {
    presence[`agent:codex-${index}`] = { registration: FIXTURE_AGENT_REGISTRATION,
      kind: "agent",
      status: "busy",
      label: `Codex ${index}`,
      activity: "Reviewing hover controls",
      instances: [
        {
          id: `instance-codex-${index}`,
          channelInstanceId: `${index + 1}`,
          label: `codex:${index + 1}`,
          connectedAt: E2E_NOW,
          lastSeenAt: E2E_NOW,
          status: "busy",
          activity: "Reviewing hover controls",
          gitBranch: "fix/agent-work-dock-clearance",
        },
      ],
    };
  }
  return presence;
}

/* What the Hub sends since Instances became records of their own: the Channel's
   own presence names no Agent, and the Web keeps them in a separate store. */
function agentRecords(agentCount: number) {
  return Array.from({ length: agentCount }, (_unused, index) => ({
    id: `channel-general:${index + 1}`,
    channelId: "channel-general",
    channelInstanceId: `${index + 1}`,
    label: `codex:${index + 1}`,
    agentName: "codex",
    registration: FIXTURE_AGENT_REGISTRATION,
    connectedAt: E2E_NOW,
    lastSeenAt: E2E_NOW,
    status: "busy",
    activity: "Reviewing hover controls",
    revision: { version: 1, sequence: 1 },
  }));
}

function messages() {
  return Array.from({ length: MESSAGE_COUNT }, (_unused, index) => ({
    messageId: `message-${index + 1}`,
    channelId: "channel-general",
    sequence: index + 1,
    body: `timeline body ${index + 1}`,
    sentAt: E2E_NOW,
    from: { ...E2E_USER_SENDER, identityId: "user:someone-else", userId: "someone-else" },
  }));
}

async function openChannelWithAgents(page: Page, agentCount: number, additionalChannels: unknown[] = [],
  { asRecords = false, pendingApproval = false } = {}) {
  const channel = {
    ...E2E_CHANNEL,
    messageCount: MESSAGE_COUNT,
    lastMessageSequence: MESSAGE_COUNT,
    updatedAt: E2E_NOW,
    ...(asRecords
      ? { memberPresence: {}, instanceRecords: agentRecords(agentCount) }
      : { memberPresence: agentPresence(agentCount) }),
  };
  if (pendingApproval) {
    const grant = {
      id: "grant-clearance-1",
      spaceId: E2E_SPACE.id,
      ownerUserId: "e2e-user",
      channelId: E2E_CHANNEL.id,
      scope: "space",
      status: "pending",
      reason: "Inspect release checklist",
      agentName: "claude",
      expiresAt: "2026-07-02T00:00:00.000Z",
      readCount: 0,
    };
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel, ...additionalChannels] });
    await fixtureJson(page, "dock-clearance-history", "**/api/xmatrix/channels/channel-general/history**",
      { messages: messages(), hasMore: false });
    await fixtureJson(page, "dock-clearance-pending", "**/api/xmatrix/channels/channel-general/cross-space-read-grants/pending**",
      { grants: [grant] });
    await fixtureJson(page, "dock-clearance-grant", `**/api/xmatrix/spaces/${E2E_SPACE.id}/cross-space-read-grants/${grant.id}`,
      { grant });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  } else {
    await openGeneralChannelWithHistory(page, channel, messages(), additionalChannels);
  }
  await expect(page.locator(".app-message-row").last()).toBeVisible();
  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
  if (pendingApproval) {
    await expect(page.locator(".app-channel-bottom-dock")).toBeVisible();
  } else {
    await expect(page.locator(".app-channel-bottom-dock")).toHaveCount(0);
  }
  // Geometry is read from the conversation's own list, not the rows it opens on.
  await conversationOpened(page);
}

async function tailGeometry(page: Page) {
  return page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>(".app-message-row"));
    const lastRow = rows[rows.length - 1];
    const button = lastRow.querySelector<HTMLElement>('button[title="Add reaction"]');
    const dock = document.querySelector<HTMLElement>(".app-channel-bottom-dock");
    const composer = document.querySelector<HTMLElement>(".app-composer");
    return {
      lastRowBottom: lastRow.getBoundingClientRect().bottom,
      button: button?.getBoundingClientRect().toJSON() ?? null,
      dockTop: dock?.getBoundingClientRect().top ?? null,
      composerTop: composer?.getBoundingClientRect().top ?? null,
    };
  });
}

/** How far the bottom obstacle (dock or composer) starts below the last message. */
async function tailClearance(page: Page) {
  const geometry = await tailGeometry(page);
  const obstacleTop = geometry.dockTop ?? geometry.composerTop ?? Number.NEGATIVE_INFINITY;
  return obstacleTop - geometry.lastRowBottom;
}

for (const agentCount of [1, 3]) {
  test(`retired bottom agent capsules leave the last message clear of the composer with ${agentCount} online agent(s)`, async ({
    page,
  }) => {
    await openChannelWithAgents(page, agentCount);

    const rows = page.locator(".app-message-row");
    const lastRow = rows.last();
    await lastRow.hover();
    await expect(lastRow.getByRole("button", { name: "Add reaction" })).toHaveCSS("opacity", "1");

    const geometry = await tailGeometry(page);
    expect(geometry.button).not.toBeNull();
    expect(geometry.dockTop).toBeNull();
    expect(geometry.composerTop).toBeGreaterThan(geometry.lastRowBottom);

    const button = geometry.button!;
    const centerY = button.top + button.height / 2;
    for (let x = button.left + 4; x < button.right - 4; x += 12) {
      await page.mouse.move(x, centerY);
      await expect.poll(() => page.evaluate(
        ([pointerX, pointerY]) => {
          const rows = Array.from(document.querySelectorAll<HTMLElement>(".app-message-row"));
          const last = rows[rows.length - 1];
          const target = last.querySelector<HTMLElement>('button[title="Add reaction"]');
          const hit = document.elementFromPoint(
            pointerX as number,
            pointerY as number
          ) as HTMLElement | null;
          return {
            opacity: target ? getComputedStyle(target).opacity : null,
            overDock: Boolean(hit?.closest(".app-channel-bottom-dock")),
          };
        },
        [x, centerY]
      ), { message: `pointer at x=${x} over the last message's hover control` }).toEqual({
        opacity: "1",
        overDock: false,
      });
    }
  });
}

test("instances arriving as records leave zero bottom dock and appear in the details rail", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openChannelWithAgents(page, 2, [], { asRecords: true });
  await expect.poll(() => tailClearance(page)).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Open @codex:1 instance details" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open @codex:2 instance details" })).toBeVisible();
});

test("a composer that grows pushes the pending approvals dock up and the timeline tail with it", async ({ page }) => {
  await openChannelWithAgents(page, 2, [], { pendingApproval: true });

  const composer = page.locator(".app-composer");
  const before = await composer.boundingBox();
  const beforeGeometry = await tailGeometry(page);
  expect(beforeGeometry.dockTop).toBeGreaterThan(beforeGeometry.lastRowBottom);

  const textarea = page.locator(".composer-textarea");
  await textarea.fill(Array.from({ length: 10 }, (_unused, line) => `draft line ${line}`).join("\n"));
  await expect
    .poll(async () => (await composer.boundingBox())?.height ?? 0)
    .toBeGreaterThan((before?.height ?? 0) + 20);

  await expect
    .poll(async () => (await tailGeometry(page)).dockTop ?? Number.POSITIVE_INFINITY)
    .toBeLessThan(beforeGeometry.dockTop!);

  await expect.poll(() => tailClearance(page)).toBeGreaterThan(0);

  const lastRow = page.locator(".app-message-row").last();
  await lastRow.hover();
  const button = (await tailGeometry(page)).button!;
  const overDock = await page.evaluate(
    ([pointerX, pointerY]) => {
      const hit = document.elementFromPoint(
        pointerX as number,
        pointerY as number
      ) as HTMLElement | null;
      return Boolean(hit?.closest(".app-channel-bottom-dock"));
    },
    [button.left + button.width / 2, button.top + button.height / 2]
  );
  expect(overDock).toBe(false);
});

test("a completion panel covers the timeline instead of pushing it up and hides the approvals dock cleanly", async ({ page }) => {
  await openChannelWithAgents(page, 2, [
    { ...E2E_CHANNEL, id: "5f0c2d4e-8a1b-4c3d-9e2f-1a2b3c4d5e6f", name: "release-train" },
  ], { pendingApproval: true });
  const beforeGeometry = await tailGeometry(page);
  const composer = page.locator(".app-composer");
  const before = await composer.boundingBox();

  type OverlapViolation = { phase: string; opacity: string; visibility: string; boxTop: number; dockBottom: number };
  type OverlapWindow = Window & { __dockOverlapViolations?: OverlapViolation[]; __dockOverlapSampling?: boolean };
  const dockVisibility = () => page.evaluate(() => {
    const dock = document.querySelector<HTMLElement>(".app-channel-bottom-dock");
    if (!dock) return null;
    const style = getComputedStyle(dock);
    return { opacity: style.opacity, visibility: style.visibility };
  });

  await page.evaluate(() => {
    const win = window as OverlapWindow;
    win.__dockOverlapViolations = [];
    win.__dockOverlapSampling = true;
    const sample = () => {
      const box = document.querySelector<HTMLElement>(".app-composer-box:not(.app-agent-work-card)");
      const dock = document.querySelector<HTMLElement>(".app-channel-bottom-dock");
      if (box && dock) {
        const boxRect = box.getBoundingClientRect();
        const dockRect = dock.getBoundingClientRect();
        if (boxRect.top < dockRect.bottom - 1) {
          const style = getComputedStyle(dock);
          if (style.opacity !== "0" || style.visibility !== "hidden") {
            win.__dockOverlapViolations!.push({
              phase: box.classList.contains("app-composer-box-mentions-open") ? "open" : "close",
              opacity: style.opacity,
              visibility: style.visibility,
              boxTop: boxRect.top,
              dockBottom: dockRect.bottom,
            });
          }
        }
      }
      if (win.__dockOverlapSampling) window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
  });

  await page.locator(".composer-textarea").fill("ship in #rel");
  await expect(page.getByTestId("composer-reference-suggestions")
    .getByRole("option", { name: /release-train/u })).toBeVisible();
  await expect
    .poll(async () => (await composer.boundingBox())?.height ?? 0)
    .toBeGreaterThan((before?.height ?? 0) + 40);
  await expect(page.locator(".app-composer-box-morphing")).toHaveCount(0);

  const open = await tailGeometry(page);
  expect(open.lastRowBottom).toBeCloseTo(beforeGeometry.lastRowBottom, 0);
  expect(open.dockTop).toBeCloseTo(beforeGeometry.dockTop!, 0);
  await expect.poll(dockVisibility).toEqual({ opacity: "0", visibility: "hidden" });

  await page.locator(".composer-textarea").fill("");
  await expect(page.locator(".app-mention-suggestions")).toHaveCount(0);
  await expect(page.locator(".app-composer-box-morphing")).toHaveCount(0);
  await expect
    .poll(async () => (await tailGeometry(page)).lastRowBottom)
    .toBeCloseTo(beforeGeometry.lastRowBottom, 0);
  await expect.poll(dockVisibility).toEqual({ opacity: "1", visibility: "visible" });

  const overlapViolations = await page.evaluate(() => {
    const win = window as OverlapWindow;
    win.__dockOverlapSampling = false;
    return win.__dockOverlapViolations ?? [];
  });
  expect(overlapViolations).toEqual([]);
});
