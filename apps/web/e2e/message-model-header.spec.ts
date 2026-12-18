import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { type Page } from "@playwright/test";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  fixtureJson,
  openChannelDetails,
  openWorkspaceWithStubs,
} from "./workspace-fixtures";

test.use({
  viewport: { width: 1280, height: 800 },
  isMobile: false,
  hasTouch: false,
  deviceScaleFactor: 1,
});

function agentMessage(overrides: {
  messageId: string;
  sequence: number;
  body: string;
  instanceId: string;
  channelInstanceId: string;
  instanceLabel: string;
  from?: Record<string, unknown>;
}) {
  return {
    messageId: overrides.messageId,
    channelId: "channel-general",
    sequence: overrides.sequence,
    body: overrides.body,
    sentAt: E2E_NOW,
    from: {
      identityId: "agent:codex",
      kind: "agent",
      label: "Codex",
      userId: "agent-owner",
      email: "codex@xmatrix.test",
      agentName: "Codex",
      instanceId: overrides.instanceId,
      channelInstanceId: overrides.channelInstanceId,
      instanceLabel: overrides.instanceLabel,
      ...overrides.from,
    },
  };
}

async function fulfillChannelHistory(page: Page, messages: unknown[]) {
  await fixtureJson(
    page,
    "channel-general-history",
    "**/api/xmatrix/channels/channel-general/history**",
    { messages, hasMore: false }
  );
}

function messageChannel() {
  return {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: E2E_NOW,
  };
}

async function openGeneralChannel(page: Page, channel: unknown, messages: unknown[]) {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fulfillChannelHistory(page, messages);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
}

test("human message headers omit the redundant identity-kind badge", async ({ page }) => {
  await openGeneralChannel(page, messageChannel(), [{
    messageId: "message-human-no-kind-badge",
    channelId: "channel-general",
    sequence: 1,
    body: "A human message without a kind label.",
    sentAt: E2E_NOW,
    from: { identityId: "user:human-header", kind: "user", label: "Human sender", userId: "human-header", email: "human@xmatrix.test" },
  }]);
  const row = page.locator(".app-message-row", { hasText: "A human message without a kind label." });
  await expect(row).toBeVisible();
  await expect(row.locator(".app-sender-kind-badge")).toHaveCount(0);
});

async function openBlockProvenance(page: Parameters<typeof openGeneralChannel>[0], text: string) {
  const row = page.locator(".app-message-row", { hasText: text });
  await expect(row).toBeVisible();
  await row.locator(".rich-message").click({ button: "right" });
  const provenance = page.getByTestId("block-provenance");
  await expect(provenance).toBeVisible();
  return provenance;
}

async function openPrepaidAgentLiveChips(
  page: Parameters<typeof openGeneralChannel>[0],
  usage: Parameters<typeof prepaidAgentChannel>[0],
) {
  await openGeneralChannel(page, prepaidAgentChannel(usage), [PREPAID_AGENT_MESSAGE]);
  const rail = await openChannelDetails(page);
  await rail.locator('[data-rail-agent-details-trigger="instance-deepseek-live"]').click();
  const liveStatus = page.locator(".app-details [data-live-agent-header-chips]");
  await expect(liveStatus.locator("[data-status-chip='model']")).toContainText("DeepSeek-V4.1-Flash");
  return liveStatus;
}

test("agent message header shows sender context snapshots", async ({ page }) => {
  await openGeneralChannel(page, messageChannel(), [
    agentMessage({
      messageId: "message-agent-model",
      sequence: 1,
      body: "The implementation is ready for review.",
      instanceId: "instance-codex-1",
      channelInstanceId: "1",
      instanceLabel: "Codex:1",
      from: {
        label: "Codex:1",
        goal: {
          active: true,
          objective: "Show model names in message headers",
          status: "active",
          updatedAt: E2E_NOW,
        },
        gitBranch: "fix-display-model-name",
        model: "gpt-5-codex",
        effort: "xhigh",
        statusChips: [
          { id: "repo", label: "Repository", value: "LambdaLabsHQ/xmatrix" },
          { id: "model", label: "Model", value: "gpt-5-codex" },
        ],
      },
    }),
  ]);

  const provenance = await openBlockProvenance(page, "The implementation is ready for review.");
  await expect(provenance.locator(".app-sender-kind-badge")).toHaveCount(0);
  await expect(provenance.locator(".app-goal-status-badge")).toHaveText("Goal: active");
  await expect(provenance.locator(".app-goal-status-badge-shell")).toHaveAttribute(
    "aria-label",
    /Show model names in message headers/
  );
  await expect(provenance.locator(".app-message-branch-badge")).toContainText("fix-display-model-name");
  const repoChip = provenance.locator("[data-status-chip='repo']");
  await expect(repoChip).toHaveText("LambdaLabsHQ/xmatrix");
  await expect(repoChip).toHaveAttribute("aria-label", "Repository: LambdaLabsHQ/xmatrix");
  const modelChip = provenance.locator("[data-status-chip='model']");
  await expect(modelChip).toContainText("gpt-5-codex");
  await expect(modelChip).toHaveAttribute("aria-label", "Model: gpt-5-codex");
  const effortChip = provenance.locator("[data-status-chip='effort']");
  await expect(effortChip).toContainText("xhigh");
  await expect(effortChip).toHaveAttribute("aria-label", "Effort: xhigh");
});

test("details rail shows live instance header labels instead of message snapshots", async ({ page }, testInfo) => {
  await openGeneralChannel(page, {
    ...messageChannel(),
    memberPresence: {
      "agent:codex": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "busy",
        label: "Codex",
        instances: [{
          id: "instance-codex-live",
          channelInstanceId: "1",
          label: "Codex:1",
          connectedAt: E2E_NOW,
          lastSeenAt: E2E_NOW,
          status: "busy",
          model: "gpt-live",
          effort: "high",
          gitBranch: "feat/live-instance-state",
          goal: { active: true, status: "in_progress", objective: "Render live status labels" },
          usage: {
            quotaUsages: [{ label: "5h", percent: 35, resetAt: "4102444800" }],
            quotaSource: "provider_api",
          },
          statusChips: [
            { id: "runtime", label: "Runtime", value: "working" },
            { id: "sandbox", label: "Sandbox", value: "workspace-write" },
          ],
        }],
      },
    },
  }, [
    agentMessage({
      messageId: "message-agent-historical-labels",
      sequence: 1,
      body: "This message keeps the previous header values.",
      instanceId: "instance-codex-live",
      channelInstanceId: "1",
      instanceLabel: "Codex:1",
      from: {
        model: "gpt-history",
        effort: "low",
        gitBranch: "fix/history-snapshot",
        statusChips: [{ id: "runtime", label: "Runtime", value: "waiting" }],
      },
    }),
  ]);

  const rail = await openChannelDetails(page);
  await rail.locator('[data-rail-agent-details-trigger="instance-codex-live"]').click();
  const liveStatus = page.locator(".app-details [data-live-agent-header-chips]");
  await expect(liveStatus).toBeVisible();
  const liveGoal = liveStatus.locator(".app-goal-status-badge");
  await expect(liveGoal).toHaveText("Goal: in_progress");
  await expect(liveGoal).toHaveClass(/app-goal-status-badge-active/);
  await expect(liveStatus.locator(".app-goal-status-badge-shell")).toHaveAttribute(
    "aria-label",
    /Live status: in_progress/
  );
  const liveBranch = liveStatus.locator("[data-live-agent-branch]");
  await expect(liveBranch).toContainText("feat/live-instance-state");
  await expect(liveBranch).toHaveClass(/app-message-branch-badge/);
  await expect(liveStatus.locator("[data-status-chip='runtime']")).toContainText("working");
  await expect(liveStatus.locator("[data-status-chip='sandbox']")).toContainText("workspace-write");
  await expect(liveStatus.locator("[data-status-chip='model']")).toContainText("gpt-live");
  await expect(liveStatus.locator("[data-status-chip='effort']")).toContainText("high");
  const usageMeter = liveStatus.locator("[data-usage-meter-chip]", { hasText: "5h" });
  const usageFill = usageMeter.locator(".app-usage-meter-fill");
  await expect(usageMeter).toContainText("35%");
  // The meter is ink on the paper, the same as the tags beside it.
  const chipMaterial = (chip: Element) => {
    const style = getComputedStyle(chip);
    return { background: style.backgroundColor, edge: style.boxShadow };
  };
  expect(await usageMeter.evaluate(chipMaterial)).toEqual(
    await liveStatus.locator("[data-status-chip='model']").evaluate(chipMaterial)
  );
  // Hovering a meter floats its tooltip at once (no native title delay), with
  // the reset time, and without moving the chip out from under the pointer.
  const usageTip = page.locator("[data-usage-meter-tip]");
  await expect(usageTip).toHaveCount(0);
  const restingBox = await usageMeter.boundingBox();
  await usageMeter.hover();
  await expect(usageTip).toBeVisible();
  await expect(usageTip).toContainText(/^5h - 35% - resets at .*2100/);
  expect(await usageMeter.boundingBox()).toEqual(restingBox);
  const tipBox = await usageTip.boundingBox();
  expect(tipBox!.x).toBeGreaterThanOrEqual(0);
  expect(tipBox!.x + tipBox!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.locator(".app-details").screenshot({ path: testInfo.outputPath("details-usage-meter-hover-tip.png") });
  await page.mouse.move(0, 0);
  await expect(usageTip).toHaveCount(0);
  await expect(usageFill).toHaveCSS("position", "absolute");
  const usageGeometry = await usageMeter.evaluate((chip) => {
    const fill = chip.querySelector<HTMLElement>(".app-usage-meter-fill");
    if (!fill) throw new Error("usage meter fill is missing");
    const chipRect = chip.getBoundingClientRect();
    const fillRect = fill.getBoundingClientRect();
    return {
      chipHeight: chipRect.height,
      chipWidth: chipRect.width,
      fillHeight: fillRect.height,
      fillWidth: fillRect.width,
    };
  });
  // The share used fills the label behind its words.
  expect(usageGeometry.fillHeight).toBeGreaterThanOrEqual(usageGeometry.chipHeight - 1);
  expect(usageGeometry.fillWidth / usageGeometry.chipWidth).toBeCloseTo(0.35, 1);
  const screenshotPath = testInfo.outputPath("details-usage-meter-35-percent.png");
  await usageMeter.screenshot({ path: screenshotPath });
  testInfo.attachments.push({
    name: "details usage meter at 35 percent",
    path: screenshotPath,
    contentType: "image/png",
  });
  await expect(liveStatus).not.toContainText("gpt-history");
  await expect(liveStatus).not.toContainText("fix/history-snapshot");
});

test("details rail usage meter hover tooltip keeps long near-limit copy unclipped", async ({ page }) => {
  await openGeneralChannel(page, {
    ...messageChannel(),
    memberPresence: {
      "agent:antigravity": {
        registration: { ...FIXTURE_AGENT_REGISTRATION, harness: "agy" },
        kind: "agent",
        status: "idle",
        label: "Antigravity",
        instances: [{
          id: "instance-agy-near-limit",
          channelInstanceId: "1",
          label: "antigravity:1",
          connectedAt: E2E_NOW,
          lastSeenAt: E2E_NOW,
          status: "idle",
          model: "gemini-4-neon",
          models: [{ id: "gemini-4-neon", label: "Gemini Neon", quotaScopes: ["Gemini"] }],
          usage: {
            quotaUsages: [{ scope: "Gemini", window: "1w", percent: 92, resetAt: "4102444800" }],
            quotaSource: "provider_api",
          },
        }],
      },
    },
  }, []);

  const rail = await openChannelDetails(page);
  await rail.locator('[data-rail-agent-details-trigger="instance-agy-near-limit"]').click();
  const usageMeter = page.locator(".app-details [data-live-agent-header-chips] [data-usage-meter-chip]", {
    hasText: "Gemini · 1w",
  });
  await expect(usageMeter).toContainText("92%");

  const usageTip = page.locator("[data-usage-meter-tip]");
  await usageMeter.hover();
  await expect(usageTip).toBeVisible();
  await expect(usageTip).toContainText(/^Usage near limit: Gemini - 1w - 92% - resets at .*2100/);

  const tipMetrics = await usageTip.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return {
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
  expect(tipMetrics.scrollWidth).toBeLessThanOrEqual(tipMetrics.clientWidth);
  expect(tipMetrics.left).toBeGreaterThanOrEqual(0);
  expect(tipMetrics.right).toBeLessThanOrEqual(tipMetrics.viewportWidth);
  expect(tipMetrics.top).toBeGreaterThanOrEqual(0);
  expect(tipMetrics.bottom).toBeLessThanOrEqual(tipMetrics.viewportHeight);
});

function prepaidAgentChannel(usage: Record<string, unknown>) {
  return {
    ...messageChannel(),
    memberPresence: {
      "agent:deepseek": { registration: { ...FIXTURE_AGENT_REGISTRATION, harness: "deepseek" },
        kind: "agent",
        status: "idle",
        label: "DeepSeek",
        instances: [{
          id: "instance-deepseek-live",
          channelInstanceId: "4",
          label: "deepseek:4",
          connectedAt: E2E_NOW,
          lastSeenAt: E2E_NOW,
          status: "idle",
          model: "DeepSeek-V4.1-Flash",
          effort: "high",
          usage: { contextUsedTokens: 30_000, contextWindowTokens: 1_000_000, ...usage },
        }],
      },
    },
  };
}

const PREPAID_AGENT_MESSAGE = agentMessage({
  messageId: "message-deepseek-live",
  sequence: 1,
  body: "Balance check.",
  instanceId: "instance-deepseek-live",
  channelInstanceId: "4",
  instanceLabel: "deepseek:4",
  from: { identityId: "agent:deepseek", label: "DeepSeek", agentName: "DeepSeek",
    model: "DeepSeek-V4.1-Flash", effort: "high" },
});

test("a prepaid Agent's card shows the money left on its account", async ({ page }, testInfo) => {
  // The reading as the Hub serves it for a prepaid account: no window, the balance in the account.
  const liveStatus = await openPrepaidAgentLiveChips(page, {
    quotaState: "observed", quotaSource: "provider_api", quotaObservedAt: E2E_NOW, quotaUsages: [],
    quotaAccount: { allowed: true, credits: { balance: 6.97, currency: "CNY" } },
  });
  await expect(liveStatus.getByTitle("Provider balance: ¥6.97 left")).toHaveText("¥6.97");
  await expect(liveStatus.locator("[data-usage-meter-chip]")).toHaveCount(1);
  await expect(liveStatus.locator("[data-usage-meter-chip]")).toContainText("ctx");
  await testInfo.attach("prepaid-balance-card", {
    body: await page.locator(".app-details").screenshot(), contentType: "image/png" });
});

test("a prepaid Agent's card without a reading keeps its other tags", async ({ page }, testInfo) => {
  // A key the provider refuses, or a failed read, leaves no reading.
  const liveStatus = await openPrepaidAgentLiveChips(page, { quotaState: "unknown" });
  await expect(liveStatus.locator("[data-usage-meter-chip]")).toContainText("ctx");
  await expect(liveStatus.getByText("¥")).toHaveCount(0);
  await testInfo.attach("prepaid-unread-card", {
    body: await page.locator(".app-details").screenshot(), contentType: "image/png" });
});

test("agent message header does not present a usage-limit snapshot as current state", async ({ page }) => {
  await openGeneralChannel(page, messageChannel(), [
    agentMessage({
      messageId: "message-agent-usage-limit",
      sequence: 1,
      body: "The turn stopped at the previous quota window.",
      instanceId: "instance-codex-expired",
      channelInstanceId: "3",
      instanceLabel: "Codex:3",
      from: {
        label: "Codex:3",
        goal: {
          active: false,
          objective: "Finish the image pipeline",
          status: "usageLimit",
          updatedAt: E2E_NOW,
        },
      },
    }),
  ]);

  const row = page.locator(".app-message-row", { hasText: "The turn stopped at the previous quota window." });
  await row.locator(".rich-message").click({ button: "right" });
  const provenance = page.getByTestId("block-provenance");
  const goalBadge = provenance.locator(".app-goal-status-badge");
  await expect(goalBadge).toHaveText("Goal: paused");
  await expect(goalBadge).not.toContainText("Finish the image pipeline");
  await expect(goalBadge).not.toContainText("usageLimit");
  await expect(provenance.locator(".app-goal-status-badge-shell")).toHaveAttribute(
    "aria-label",
    /Status when sent: usage limit/
  );
});

test("agent usage alerts stop at the provider-reported reset time", async ({ page }) => {
  const quotaUsage = (resetAt: string) => ({
    quotaUsages: [{ label: "5h", percent: 100, resetAt }],
    quotaSource: "provider_api",
  });
  const channel = {
    ...E2E_CHANNEL,
    memberPresence: {
      "agent:codex": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "online",
        label: "Codex",
        email: "codex@xmatrix.test",
        instances: [
          {
            id: "instance-expired-quota",
            channelInstanceId: "5",
            label: "expired quota",
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
            status: "idle",
            usage: quotaUsage("1"),
          },
        ],
      },
      "agent:codex-current": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "online",
        label: "Current Codex",
        email: "current-codex@xmatrix.test",
        instances: [
          {
            id: "instance-current-quota",
            channelInstanceId: "6",
            label: "current quota",
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
            status: "idle",
            usage: quotaUsage("4102444800"),
          },
        ],
      },
    },
  };

  await page.setViewportSize({ width: 1440, height: 800 });
  await openGeneralChannel(page, channel, []);

  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
  const rail = await openChannelDetails(page);
  const expiredRow = rail.locator('[data-rail-agent]').filter({ hasText: "@Codex:5" });
  const currentRow = rail.locator('[data-rail-agent]').filter({ hasText: "@Current Codex:6" });
  await expect(expiredRow).toHaveCount(1);
  await expect(expiredRow.locator('[title*="Usage limit reached"]')).toHaveCount(0);
  await expect(currentRow).toHaveCount(1);
  await expect(currentRow.locator('[title*="Usage limit reached"]').first()).toBeVisible();

  await currentRow.locator('[data-rail-agent-details-trigger]').click();
  const details = rail.locator('[data-rail-agent-details]');
  const toolbar = details.getByRole("toolbar", { name: "Controls for current quota" });
  await expect(toolbar.getByRole("button", { name: "Stop current quota" })).toBeVisible();
  const railBox = await rail.boundingBox();
  const detailsBox = await details.boundingBox();
  expect(railBox).not.toBeNull();
  expect(detailsBox).not.toBeNull();
  expect(detailsBox!.x).toBeGreaterThanOrEqual(railBox!.x - 1);
  expect(detailsBox!.x + detailsBox!.width).toBeLessThanOrEqual(railBox!.x + railBox!.width + 1);
  await rail.screenshot({ path: test.info().outputPath("usage-limit-rail.png") });
});

test("agent message header does not derive historical context from live instance", async ({ page }) => {
  const channel = {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: E2E_NOW,
    memberPresence: {
      "agent:codex": { registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "offline",
        label: "Codex",
        email: "codex@xmatrix.test",
        instances: [
          {
            id: "instance-codex-live",
            channelInstanceId: "4",
            label: "Codex:4",
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
            status: "online",
            goal: {
              active: true,
              objective: "Live goal should not rewrite old message headers",
              status: "active",
              updatedAt: E2E_NOW,
            },
            gitBranch: "live-branch",
            model: "gpt-5-codex",
          },
        ],
      },
    },
  };

  await openGeneralChannel(page, channel, [
    agentMessage({
      messageId: "message-agent-presence-model",
      sequence: 1,
      body: "This came from an older sender snapshot.",
      instanceId: "instance-codex-live",
      channelInstanceId: "4",
      instanceLabel: "Codex:4",
    }),
  ]);

  const provenance = await openBlockProvenance(page, "This came from an older sender snapshot.");
  await expect(provenance.locator(".app-sender-instance-stale-badge")).toHaveCount(0);
  await expect(provenance.locator(".app-goal-status-badge")).toHaveCount(0);
  await expect(provenance.locator(".app-message-branch-badge")).toHaveCount(0);
  await expect(provenance.locator("[data-status-chip='model'], [data-status-chip='effort']")).toHaveCount(0);
});

test("hub system notices keep the xMatrix identity instead of the owning user's profile", async ({ page }) => {
  await openGeneralChannel(
    page,
    {
      ...messageChannel(),
      memberPresence: {
        "user:owner-legend": {
          kind: "user",
          status: "online",
          label: "Legend",
          email: "legend@xmatrix.test",
          avatarUrl: "https://avatars.xmatrix.test/legend.png",
        },
      },
    },
    [
      {
        messageId: "system:machine-stop-result:e2e",
        channelId: "channel-general",
        sequence: 1,
        // The hub appends this notice under the machine owner's principal.
        body: "Stopped @codex-legend on Devs-MacBook-Pro.local. The Machine confirmed the process tree is terminated.",
        sentAt: E2E_NOW,
        from: {
          identityId: "user:owner-legend",
          kind: "user",
          label: "xMatrix",
          userId: "owner-legend",
          email: "legend@xmatrix.test",
          avatarUrl: "/brand/xmatrix-management-icon.png",
        },
        metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true },
      },
    ]
  );

  const row = page.locator(".app-message-row", {
    hasText: "The Machine confirmed the process tree is terminated.",
  });
  await expect(row).toBeVisible();
  await row.locator(".rich-message").click({ button: "right" });
  const provenance = page.getByTestId("block-provenance");
  await expect(provenance.locator(".app-message-author-name")).toHaveText("xMatrix");
  await expect(provenance.locator(".app-sender-kind-badge")).toHaveCount(0);
  await expect(row.locator(".identity-avatar-status")).toHaveCount(0);
});


for (const relay of [false, true]) for (const legacy of [true, false]) test(`cross-Channel ${relay ? "relayed reply" : "link"} Machine badge resolves ${legacy ? "an old exact Instance" : "a stopped sender snapshot"}`, async ({ page }) => {
  const key = { spaceId: E2E_SPACE.id, ownerUserId: "agent-owner", machineId: "machine:server", harness: "codex" };
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [{ ...messageChannel(),
    members: ["agent:codex"], memberPresence: { "agent:codex": { kind: "agent", label: "Codex",
      registration: { ownerUserId: key.ownerUserId, machineId: "machine:laptop", harness: key.harness },
      instances: [{ id: "local:1", channelInstanceId: "1", status: "idle", name: "Codex" }],
    } },
  }] });
  await fixtureJson(page, "registration-catalog", "**/api/xmatrix/spaces/*/agent-registrations", {
    capabilities: [],
    registrations: [{ key, machineName: "fixture-node", ownerName: "Owner",
      ...(legacy ? { live: { machine: { online: true }, running: [
        { instanceId: "origin:1", channelId: "origin", channelInstanceId: "1" },
      ] } } : {}) },
      { key: { ...key, machineId: "machine:laptop" }, machineName: "Laptop",
        live: { machine: { online: true }, running: [
          { instanceId: "local:1", channelId: "channel-general", channelInstanceId: "1" },
        ] } }],
  });
  const registration = { ownerUserId: key.ownerUserId, machineId: key.machineId, harness: key.harness };
  const message = agentMessage({ messageId: `cross-machine-${legacy}`, sequence: 1,
    body: "The sender works in another Channel.", instanceId: "origin:1", channelInstanceId: "1", instanceLabel: "codex:1",
    from: { originChannelId: "origin", ...(legacy ? {} : { registration: {
      ownerUserId: key.ownerUserId, machineId: key.machineId, harness: key.harness,
    } }) },
  });
  if (relay) {
    message.from = { kind: "user", identityId: "user:link-owner", userId: "link-owner", email: "", label: "codex:1" };
    message.metadata = { xmatrixProvenance: "cross_channel_reply", crossChannelReply: {
      sourceChannelId: "origin", sourceMessageId: "reply-1", replierKind: "agent",
      replierInstanceId: "origin:1", ...(legacy ? {} : { replierRegistration: registration }),
    } };
  }
  await fulfillChannelHistory(page, [message]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const row = page.locator(".app-message-row", { hasText: "The sender works in another Channel." });
  await row.locator(".rich-message").click({ button: "right" });
  const provenance = page.getByTestId("block-provenance");
  await expect(provenance.locator(".app-agent-identity-labels")).toContainText("fixture-node");
  await expect(provenance.locator(".app-agent-identity-labels")).not.toContainText("Unnamed machine");
  await expect(provenance.locator(".app-agent-identity-labels")).not.toContainText("Laptop");
});
