import { expect, test, type Locator } from "@playwright/test";
import { refreshCatalogChannel } from "./channel-catalog-refresh";
import {
  E2E_CHANNEL,
  E2E_MOBILE_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  FIXTURE_AGENT_REGISTRATION,
  installWorkspaceStubs,
  openChannelDetails,
} from "./workspace-fixtures";

function buildQuietMetaChannel(active = true) {
  return {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    memberPresence: {
      "agent:antigravity": {
        kind: "agent",
        status: "busy",
        label: "antigravity",
        registration: { ...FIXTURE_AGENT_REGISTRATION, ownerUserId: "e2e-user", harness: "antigravity", machineId: "machine-alpha" },
        instances: [
          {
            id: "instance-agy-1",
            channelInstanceId: "1",
            label: "antigravity:1",
            status: "busy",
            hostName: "workstation-a",
            machineId: "machine-alpha",
            repository: "LambdaLabsHQ/xmatrix",
            model: "claude-opus-5-5",
            effort: "medium",
            models: [{ id: "claude-opus-5-5", model: "claude-opus-5-5", displayName: "Claude Opus 5.5" }],
            statusChips: [
              { id: "model", label: "Model", value: "Claude Opus 5.5" },
              { id: "effort", label: "Effort", value: "medium" },
              { id: "ctx", label: "ctx", percent: 31 },
              { id: "quota:5h", label: "5h", percent: 0 },
              { id: "quota:1w", label: "1w", percent: 0 },
            ],
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
          },
        ],
      },
      "agent:codex": {
        kind: "agent",
        status: "busy",
        label: "codex",
        registration: { ...FIXTURE_AGENT_REGISTRATION, ownerUserId: "e2e-user", harness: "codex", machineId: "machine-beta" },
        instances: [
          {
            id: "instance-codex-2",
            channelInstanceId: "2",
            label: "codex:2",
            status: "busy",
            hostName: "workstation-b",
            machineId: "machine-beta",
            repository: "LambdaLabsHQ/xmatrix",
            model: "gpt-5.4",
            goal: { active, status: active ? "active" : "paused", objective: "Verify the release" },
            effort: "high",
            statusChips: [
              { id: "model", label: "Model", value: "GPT-5.4" },
              { id: "ctx", label: "ctx", percent: 86 },
              { id: "quota:5h", label: "5h", percent: 18 },
            ],
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
          },
        ],
      },
    },
  };
}

const REGISTRATIONS = [
  {
    key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "machine-alpha", harness: "antigravity" },
    displayName: "antigravity",
    machineName: "workstation-a",
    live: {
      machine: {
        online: true,
        resources: { observedAt: E2E_NOW, cpuUsagePercent: 34, memoryTotalBytes: 100, memoryAvailableBytes: 66 },
      },
      running: [],
    },
  },
  {
    key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "machine-beta", harness: "codex" },
    displayName: "codex",
    machineName: "workstation-b",
    live: {
      machine: {
        online: true,
        resources: { observedAt: E2E_NOW, cpuUsagePercent: 22, memoryTotalBytes: 100, memoryAvailableBytes: 78 },
      },
      running: [],
    },
  },
];

async function expectAvatarCentered(row: Locator, name: string) {
  // Measure both in one frame, even while the mobile drawer is sliding into view.
  const pair = row.locator(".identity-avatar-face").or(row.getByText(name, { exact: true }));
  await expect(pair).toHaveCount(2);
  const [face, label] = await pair.evaluateAll((elements) => elements.map((element) => {
    const { top, height } = element.getBoundingClientRect();
    return top + height / 2;
  }));
  expect(Math.abs(face - label), `Avatar alignment for ${name}`).toBeLessThanOrEqual(0.5);
}

async function expectGoalFirst(row: Locator) {
  const meta = row.locator("[data-rail-agent-quiet-meta]");
  const badge = meta.locator(".app-goal-status-badge");
  await expect(badge).toHaveText("Goal: active");
  await expect(badge).toBeInViewport({ ratio: 1 });
  await expect(meta.locator(".app-goal-status-badge-shell")).toHaveAttribute("aria-label", /Verify the release/);
  const alert = meta.locator("[data-rail-agent-exception-chip]");
  await expect(alert).toBeInViewport({ ratio: 1 });
  const others = meta.locator("[data-quiet-meta]:visible, [data-rail-agent-exception-chip]");
  const goalRight = await badge.evaluate((el) => el.getBoundingClientRect().right);
  const firstOther = await others.evaluateAll((items) => Math.min(...items.map((el) => el.getBoundingClientRect().left)));
  expect(firstOther).toBeGreaterThanOrEqual(goalRight);
}

async function openQuietMetaChannel(page: Parameters<typeof installWorkspaceStubs>[0]) {
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [buildQuietMetaChannel()],
    registrations: REGISTRATIONS,
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const rail = await openChannelDetails(page);
  await expectAvatarCentered(rail.locator('[data-rail-human="e2e-user"]'), "E2E Tester");
  await expectAvatarCentered(rail.locator('[data-rail-agent="instance-agy-1"]'), "@antigravity:1");
  return rail;
}

test.describe("desktop 1440px collaborator quiet metadata and in-place inline expansion", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 2 });

  test("renders quiet icon-text metadata, promotes strained metrics as paper tags, and expands details in place inside Collaborators", async ({ page }) => {
    const rail = await openQuietMetaChannel(page);
    const healthyRow = rail.locator('[data-rail-agent="instance-agy-1"]');
    const strainedRow = rail.locator('[data-rail-agent="instance-codex-2"]');

    await expect(healthyRow).toBeVisible();
    await expect(strainedRow).toBeVisible();

    // Resting rows stay compact (<= 56px) and surface quiet icon+text metadata with zero tag fill.
    expect((await healthyRow.boundingBox())?.height ?? 999).toBeLessThanOrEqual(56);
    expect((await strainedRow.boundingBox())?.height ?? 999).toBeLessThanOrEqual(56);

    const healthyMeta = healthyRow.locator('[data-rail-agent-quiet-meta="instance-agy-1"]');
    await expect(healthyMeta.locator('[data-quiet-meta="model"]')).toHaveText("Claude Opus 5.5");
    await expect(healthyMeta.locator('[data-quiet-meta="machine"]')).toHaveText("workstation-a");
    await expect(healthyMeta.locator('[data-quiet-meta="repo"]')).toHaveText("xmatrix");
    await expect(healthyMeta.locator('[data-rail-agent-exception-chip]')).toHaveCount(0);

    // Quiet items have transparent background (no pill background fill).
    const quietBg = await healthyMeta.locator('[data-quiet-meta="model"]').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(quietBg).toBe("rgba(0, 0, 0, 0)");

    // Strained agent promotes ctx 86% inline as a paper tag with yellow background UsageMeterFill.
    const strainedMeta = strainedRow.locator('[data-rail-agent-quiet-meta="instance-codex-2"]');
    await expectGoalFirst(strainedRow);
    const exceptionChip = strainedMeta.locator('[data-rail-agent-exception-chip="ctx"]');
    await expect(exceptionChip).toBeVisible();
    await expect(exceptionChip).toContainText("ctx 86%");
    await expect(exceptionChip.locator(".app-usage-meter-fill")).toHaveAttribute("data-tone", "yellow");

    await rail.screenshot({ path: test.info().outputPath("desktop-collaborators-resting.png") });

    // Clicking `...` expands details in place inside the row (no sub-page replacement, no back header, sibling rows stay visible).
    const healthyTrigger = healthyRow.locator('[data-rail-agent-details-trigger="instance-agy-1"]');
    await expect(healthyTrigger).toHaveAttribute("aria-expanded", "false");
    await healthyTrigger.click();
    await expect(healthyTrigger).toHaveAttribute("aria-expanded", "true");
    await expect(healthyRow).toHaveAttribute("data-rail-agent-expanded", "true");
    const details = healthyRow.locator('[data-rail-agent-details="instance-agy-1"]');
    await expect(details).toBeVisible();
    await expect(rail.locator('[data-rail-agent-back]')).toHaveCount(0);
    await expect(strainedRow).toBeVisible();
    await expect(details.locator('[data-status-chip="model"]')).toContainText("Claude Opus 5.5");
    await expect(details.locator('[data-status-chip="repo"]')).toContainText("LambdaLabsHQ/xmatrix");
    await expect(details.getByRole("toolbar", { name: "Controls for antigravity:1" })).toBeVisible();

    const detailsStyle = await details.evaluate((el) => ({
      boxShadow: getComputedStyle(el).boxShadow,
      borderTopWidth: getComputedStyle(el).borderTopWidth,
    }));
    expect(detailsStyle.boxShadow).toBe("none");
    expect(detailsStyle.borderTopWidth).toBe("0px");

    await rail.screenshot({ path: test.info().outputPath("desktop-collaborators-expanded.png") });

    // Clicking `...` on another visible row switches expansion directly in one click.
    const strainedTrigger = strainedRow.locator('[data-rail-agent-details-trigger="instance-codex-2"]');
    await strainedTrigger.click();
    await expect(details).toHaveCount(0);
    await expect(healthyTrigger).toHaveAttribute("aria-expanded", "false");
    await expect(strainedTrigger).toHaveAttribute("aria-expanded", "true");
    const strainedDetails = strainedRow.locator('[data-rail-agent-details="instance-codex-2"]');
    await expect(strainedDetails).toBeVisible();
    await expect(strainedRow.locator(".app-goal-status-badge")).toHaveText("Goal: active");
    await expect(healthyRow).toBeVisible();

    // Clicking `...` again on the expanded row collapses it cleanly back to resting height.
    await strainedTrigger.click();
    await expect(strainedDetails).toHaveCount(0);
    await expect(strainedTrigger).toHaveAttribute("aria-expanded", "false");
    expect((await strainedRow.boundingBox())?.height ?? 999).toBeLessThanOrEqual(56);

    await refreshCatalogChannel(page, "goal-paused", { ...buildQuietMetaChannel(false), name: "paused" });
    await expect(strainedRow.locator(".app-goal-status-badge")).toHaveCount(0);
    await refreshCatalogChannel(page, "goal-active", { ...buildQuietMetaChannel(), name: "resumed" });
    await expectGoalFirst(strainedRow);
  });
});

test.describe("mobile 390px collaborator quiet metadata and in-place inline expansion", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("mobile sheet renders quiet metadata and expands and collapses in place cleanly", async ({ page }) => {
    const drawer = await openQuietMetaChannel(page);
    const healthyRow = drawer.locator('[data-rail-agent="instance-agy-1"]');
    const strainedRow = drawer.locator('[data-rail-agent="instance-codex-2"]');
    await expect(healthyRow.locator('[data-quiet-meta="model"]')).toHaveText("Claude Opus 5.5");
    await expect(drawer.locator('[data-rail-agent-exception-chip="ctx"]')).toContainText("ctx 86%");
    await expectGoalFirst(strainedRow);
    await page.screenshot({ path: test.info().outputPath("mobile-collaborators-resting.png") });

    const healthyTrigger = healthyRow.locator('[data-rail-agent-details-trigger="instance-agy-1"]');
    await healthyTrigger.tap();
    const details = healthyRow.locator('[data-rail-agent-details="instance-agy-1"]');
    await expect(details).toBeVisible();
    await expect(drawer.locator('[data-rail-agent-back]')).toHaveCount(0);
    await expect(strainedRow).toBeVisible();
    await expect(details.getByRole("toolbar", { name: "Controls for antigravity:1" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("mobile-collaborators-expanded.png") });

    await healthyTrigger.tap();
    await expect(details).toHaveCount(0);
    await expect(healthyRow).toBeVisible();
    await expect(strainedRow).toBeVisible();
  });
});
