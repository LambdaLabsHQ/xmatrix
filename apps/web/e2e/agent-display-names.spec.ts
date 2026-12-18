import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, fixtureJson, installWorkspaceStubs, openChannelDetails } from "./workspace-fixtures";
import { expectDraft } from "./composer-draft";

test.use(E2E_DESKTOP_CONTEXT);

/** A Channel with one codex registration, `@codex` typed into its composer. */
async function draftCodexMention(page: Page) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL],
    registrations: [{
      key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "machine-0", harness: "codex" },
      displayName: "codex", machineName: "MacBook",
    }],
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const draft = page.locator('[data-live-block-editor="insert"]').first();
  await draft.fill("@codex");
  return draft;
}

test("same-name Agents collapse to one shout without offering retired launch suffixes", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL],
    registrations: ["MacBook", "Server"].map((machineName, index) => ({
      key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: `machine-${index}`, harness: "codex" },
      displayName: "codex", machineName,
    })),
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const draft = page.locator('[data-live-block-editor="insert"]').first();
  await draft.fill("@codex");
  const choices = page.locator(".app-mention-suggestions").getByRole("option");
  await expect(choices.filter({ hasText: "codex" })).toHaveCount(1);
  await expect(choices.filter({ hasText: "MacBook" })).toHaveCount(0);
  await expect(choices.filter({ hasText: "Server" })).toHaveCount(0);
  await choices.filter({ hasText: "codex" }).click();
  await expectDraft(draft, "@codex ");
  await expect(page.getByLabel("Task launch conditions")).toHaveCount(0);
  await expect(choices.filter({ hasText: "Start persistent instance" })).toHaveCount(0);
  await expect(choices.filter({ hasText: "Run one-shot task" })).toHaveCount(0);

  await expect(page.getByLabel("Task launch conditions")).toHaveCount(0);
  await expectDraft(draft, "@codex ");
});

test("mention dropdown renders as a flat PaperPopover with coloured paper category labels, aligned full-bleed rows, and shadowless faces", async ({ page }) => {
  await draftCodexMention(page);
  const popover = page.getByTestId("live-block-mention-menu");
  const card = popover.locator("[data-material='paper-popover']");
  const panel = popover.locator(".app-mention-suggestions");
  const option = panel.getByRole("option").filter({ hasText: "codex" }).first();
  const categoryLabel = panel.locator(".app-list-section-label").first();

  await expect(card).toBeVisible();
  await expect(option).toBeVisible();
  await expect(option).toHaveAttribute("aria-selected", "true");
  await expect(categoryLabel).toBeVisible();

  const metrics = await option.evaluate((optionEl) => {
    const portalEl = optionEl.closest("[data-testid='live-block-mention-menu']") as HTMLElement | null;
    const cardEl = optionEl.closest("[data-material='paper-popover']") as HTMLElement | null;
    const panelEl = optionEl.closest(".app-mention-suggestions") as HTMLElement | null;
    const labelEl = panelEl?.querySelector(".app-list-section-label") as HTMLElement | null;
    const faceEl = optionEl.querySelector(".identity-avatar-face") as HTMLElement | null;
    if (!portalEl || !cardEl || !panelEl || !labelEl || !faceEl) return null;

    const cardStyle = getComputedStyle(cardEl);
    const optionStyle = getComputedStyle(optionEl);
    const labelStyle = getComputedStyle(labelEl);
    const faceStyle = getComputedStyle(faceEl);
    const panelBox = panelEl.getBoundingClientRect();
    const optionBox = optionEl.getBoundingClientRect();
    const labelBox = labelEl.getBoundingClientRect();
    const faceBox = faceEl.getBoundingClientRect();

    return {
      portalHasAppScope: portalEl.classList.contains("xmatrix-app"),
      cardShadow: cardStyle.boxShadow,
      cardBackdrop: cardStyle.backdropFilter,
      cardBorderWidth: cardStyle.borderTopWidth,
      cardBg: cardStyle.backgroundColor,
      optionRadius: optionStyle.borderRadius,
      optionBg: optionStyle.backgroundColor,
      optionBackdrop: optionStyle.backdropFilter,
      optionShadow: optionStyle.boxShadow,
      optionLeftDelta: optionBox.left - panelBox.left,
      optionRightDelta: panelBox.right - optionBox.right,
      labelRadius: labelStyle.borderRadius,
      labelShadow: labelStyle.boxShadow,
      labelBackdrop: labelStyle.backdropFilter,
      labelBg: labelStyle.backgroundColor,
      labelColor: labelStyle.color,
      labelToFaceLeftDelta: Math.abs(labelBox.left - faceBox.left),
      faceShadow: faceStyle.boxShadow,
      faceBackdrop: faceStyle.backdropFilter,
    };
  });

  const isShadowless = (value: string) =>
    value === "none"
    || value
      .split(/,(?![^(]*\))/u)
      .map((layer) => layer.trim())
      .every((layer) => /^rgba\(0,\s*0,\s*0,\s*0\)\s+0px\s+0px\s+0px\s+0px$/u.test(layer));

  expect(metrics).not.toBeNull();
  expect(metrics!.portalHasAppScope).toBe(true);
  // Flat warm PaperPopover: no border, no drop shadow, no backdrop blur.
  expect(isShadowless(metrics!.cardShadow)).toBe(true);
  expect(metrics!.cardBackdrop).toBe("none");
  expect(metrics!.cardBorderWidth).toBe("0px");
  expect(metrics!.cardBg).not.toBe("rgba(0, 0, 0, 0)");
  // Full-bleed edge-to-edge paper rows with flat ink wash selection.
  expect(metrics!.optionRadius).toBe("0px");
  expect(metrics!.optionBackdrop).toBe("none");
  expect(isShadowless(metrics!.optionShadow)).toBe(true);
  expect(metrics!.optionBg).not.toBe("rgba(0, 0, 0, 0)");
  expect(metrics!.optionLeftDelta).toBeCloseTo(0, 0);
  expect(metrics!.optionRightDelta).toBeCloseTo(0, 0);
  // Coloured flat paper section tag (not a shadowed white pill), aligned with faces below.
  expect(metrics!.labelRadius).toBe("6px");
  expect(isShadowless(metrics!.labelShadow)).toBe(true);
  expect(metrics!.labelBackdrop).toBe("none");
  expect(metrics!.labelBg).not.toBe("rgba(0, 0, 0, 0)");
  expect(metrics!.labelToFaceLeftDelta).toBeLessThanOrEqual(1);
  // Faces inside the paper menu wear no liquid-glass shadow or blur.
  expect(isShadowless(metrics!.faceShadow)).toBe(true);
  expect(metrics!.faceBackdrop).toBe("none");
});

test("message headers and the details rail distinguish same-name Agents by owner and machine", async ({ page }) => {
  // Two registrations of the same harness and name on different owners' machines.
  const agents = ["MacBook", "Server"].map((hostName, index) => ({
    instanceId: `channel-general:${index + 1}`, ownerUserId: `owner-${index}`, hostName,
    registration: { ownerUserId: `owner-${index}`, machineId: `machine:${hostName}`, harness: "codex" },
  }));
  const members = agents.map((agent, index) => ({ userId: agent.ownerUserId, name: `Owner ${index}`,
    email: `owner-${index}@example.test`, role: "member", joinedAt: E2E_NOW }));
  const channel = { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2,
    memberPresence: Object.fromEntries(agents.map((agent) => [agent.instanceId, {
      kind: "agent", status: "busy", label: "codex", registration: agent.registration, instances: [{
        id: agent.instanceId, channelInstanceId: agent.instanceId.split(":")[1], label: "codex", status: "busy",
        hostName: agent.hostName, connectedAt: E2E_NOW, lastSeenAt: E2E_NOW,
      }],
    }])) };
  await installWorkspaceStubs(page, { spaces: [{ ...E2E_SPACE, members: [...E2E_SPACE.members, ...members] }],
    channels: [channel], registrations: agents.map((agent, index) => ({
      key: { spaceId: E2E_SPACE.id, ...agent.registration }, displayName: "codex", machineName: `Chosen Machine ${index}`,
    })) });
  await fixtureJson(page, "identity-label-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: agents.map((agent, index) => ({ messageId: `message-${index}`, channelId: E2E_CHANNEL.id,
      sequence: index + 1, body: `Report from machine ${index}`, sentAt: E2E_NOW,
      from: { kind: "agent", identityId: `agent:${agent.instanceId}`, agentId: agent.instanceId,
        userId: agent.ownerUserId, email: "", label: "codex", agentName: "codex", instanceId: agent.instanceId,
        channelInstanceId: agent.instanceId.split(":")[1], instanceLabel: "codex" },
    })), hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const provenance = page.getByTestId("block-provenance");
  for (const [index] of agents.entries()) {
    const row = page.locator(".app-message-row", { hasText: `Report from machine ${index}` });
    await row.locator(".rich-message").click({ button: "right" });
    const labels = provenance.locator(".app-agent-identity-labels");
    // The icon names the field, so the tag carries the value alone — no "owner:" prefix.
    await expect(labels.locator("[data-status-chip=owner]")).toHaveText(`Owner ${index}`);
    await expect(labels.locator("[data-status-chip=machine]")).toHaveText(`Chosen Machine ${index}`);
    await expect(labels).not.toContainText(`Owner ${1 - index}`);
    // The time is a property of the message, so it comes before every tag the
    // sender happens to carry — identity tags included.
    await expect.poll(() => provenance.evaluate((element) => {
      const time = element.querySelector(".app-message-timestamp");
      const tags = Array.from(element.querySelectorAll(
        ".app-agent-identity-labels, .app-status-chip-badge, .app-sender-kind-badge, .app-message-branch-badge",
      ));
      if (!time || tags.length === 0) return "no tags rendered";
      const before = tags.every((tag) => (time.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
      return before ? "time first" : "a tag precedes the time";
    })).toBe("time first");
    await page.keyboard.press("Escape");
  }
  const rail = await openChannelDetails(page);
  for (const [index, agent] of agents.entries()) {
    await rail.locator(`[data-rail-agent-details-trigger="${agent.instanceId}"]`).click();
    const popover = rail.locator(`[data-rail-agent-popover="${agent.instanceId}"]`);
    const railLabels = popover.locator(".app-agent-identity-labels").filter({ hasText: `Owner ${index}` });
    await expect(railLabels.locator("[data-status-chip=machine]")).toHaveText(`Chosen Machine ${index}`);
    await page.keyboard.press("Escape");
  }
});

test("a Machine tag ignores disk for its fill but shows disk in its hover details", async ({ page }) => {
  const instanceId = "channel-general:1";
  const registration = { ownerUserId: "e2e-user", machineId: "machine:grok", harness: "codex" };
  const channel = { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1,
    memberPresence: { [instanceId]: { kind: "agent", status: "busy", label: "codex", registration, instances: [{
      id: instanceId, channelInstanceId: "1", label: "codex", status: "busy", hostName: "grok",
      connectedAt: E2E_NOW, lastSeenAt: E2E_NOW,
    }] } } };
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel], registrations: [{
    key: { spaceId: E2E_SPACE.id, ...registration }, displayName: "codex", machineName: "Grok",
    live: { machine: { online: true, resources: { observedAt: E2E_NOW, cpuUsagePercent: 40,
      memoryTotalBytes: 100, memoryAvailableBytes: 40, diskTotalBytes: 100, diskAvailableBytes: 5 } }, running: [] },
  }] });
  await fixtureJson(page, "machine-load-tag-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "message-0", channelId: E2E_CHANNEL.id, sequence: 1, body: "Report from grok", sentAt: E2E_NOW,
      from: { kind: "agent", identityId: `agent:${instanceId}`, agentId: instanceId, userId: "e2e-user", email: "",
        label: "codex", agentName: "codex", instanceId, channelInstanceId: "1", instanceLabel: "codex" } }],
    hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const row = page.locator(".app-message-row", { hasText: "Report from grok" });
  await row.locator(".rich-message").click({ button: "right" });
  const tag = page.getByTestId("block-provenance").locator("[data-machine-load-tag]");
  await expect(tag.locator("[data-status-chip=machine]")).toHaveText("Grok");
  const fill = tag.locator("[data-status-chip=machine] .app-usage-meter-fill");
  await expect(fill).toHaveAttribute("data-tone", "green");
  await expect(fill).toHaveAttribute("style", /width:\s*60%/);
  await expect(page.locator("[data-machine-load-tip]")).toHaveCount(0);
  await tag.hover();
  const tip = page.locator("[data-machine-load-tip]");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("Grok");
  await expect(tip.getByTestId("machine-load-glance")).toHaveAttribute("aria-label", "CPU 40%, Mem 60%, Disk 95%");
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
});

test("the details rail tags where an Agent works: repository when there is one, path otherwise", async ({ page }) => {
  const machineId = "machine-legend";
  const profile = {
    id: "agent:owner:profile-0", spaceId: E2E_SPACE.id, userId: "owner-0",
    name: "claude", type: "claude_code", lifetime: "short", email: "agent-0@example.test",
    metadata: { hostName: "Workstation", machineId }, createdAt: E2E_NOW, updatedAt: E2E_NOW,
  };
  // A repo summon lands in a pool slot, so the path says nothing a human wants.
  const repoCwd = "/Users/dev/.config/xmatrix/repo-pools/b43d69/slots/77961a92";
  const plainCwd = "/Users/dev/code/scratchpad";
  const instance = (suffix: string, cwd: string) => ({
    id: `instance-${suffix}`, channelInstanceId: suffix, label: `claude:${suffix}`, status: "busy",
    hostName: "Workstation", machineId, cwd, connectedAt: E2E_NOW, lastSeenAt: E2E_NOW,
  });
  await installWorkspaceStubs(page, {
    spaces: [{ ...E2E_SPACE, members: [...E2E_SPACE.members, { userId: "owner-0", name: "Legend Wang",
      email: "owner-0@example.test", role: "member", joinedAt: E2E_NOW }] }],
    channels: [{ ...E2E_CHANNEL, memberPresence: { [profile.id]: { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status: "busy",
      label: "claude", instances: [{ ...instance("1", repoCwd), repository: "LambdaLabsHQ/xmatrix" },
        instance("2", plainCwd)] } } }],
    // Managed repository checkouts have no registered Workspace row.
    workspaces: [],
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const rail = await openChannelDetails(page);
  await rail.locator('[data-rail-agent-details-trigger="instance-1"]').click();
  await expect(rail.locator('[data-rail-agent-popover="instance-1"] [data-status-chip=repo]')).toHaveText("LambdaLabsHQ/xmatrix");
  await page.keyboard.press("Escape");
  await rail.locator('[data-rail-agent-details-trigger="instance-2"]').click();
  const secondPopover = rail.locator('[data-rail-agent-popover="instance-2"]');
  await expect(secondPopover.locator("[data-status-chip=workspace]")).toHaveText("code/scratchpad");
  // The machine is its own tag; the working directory never repeats it.
  await expect(secondPopover.locator("[data-status-chip=workspace]")).not.toContainText("Workstation");
});

test("a historical failure notice displays the current Machine name rather than its old hostname", async ({ page }) => {
  const machineId = "machine:grok";
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1 }],
    registrations: [{ key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId, harness: "grok" },
      displayName: "grok", machineName: "Grok Bot Machine" }],
  });
  await fixtureJson(page, "machine-name-failure-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId: "machine-failure", channelId: E2E_CHANNEL.id, sequence: 1, sentAt: E2E_NOW,
      body: "Couldn't start @grok on cursor during wrapper_startup_failed.\n\nAuthentication required.",
      metadata: { source: "machine_run_failure", xmatrixSystemNotice: true, xmatrixProvenance: "system_fact",
        machineId, machineOwnerUserId: "e2e-user" },
      from: { kind: "user", identityId: "user:e2e-user", userId: "e2e-user", email: "e2e@xmatrix.test", label: "xMatrix" },
    }], hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const notice = page.locator('[data-system-notice="machine_run_failure"]');
  await expect(notice).toContainText("@grok · Grok Bot Machine");
  await expect(notice).not.toContainText("cursor");
  expect(await notice.evaluate((node) => getComputedStyle(node).boxShadow)).toBe("none");
});

test("a Machine tag and its hover card open that Machine's page, only for a Machine the reader can open", async ({ page }) => {
  const agents = [
    { instanceId: "channel-general:1", channelInstanceId: "1", hostName: "grok", machineName: "Grok",
      registration: { ownerUserId: "e2e-user", machineId: "machine:grok", harness: "codex" } },
    // Someone else's Machine: the reader's Machines view has no page for it.
    { instanceId: "channel-general:2", channelInstanceId: "2", hostName: "elsewhere", machineName: "Elsewhere",
      registration: { ownerUserId: "owner-1", machineId: "machine:elsewhere", harness: "codex" } },
  ];
  const channel = { ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2,
    memberPresence: Object.fromEntries(agents.map((agent) => [agent.instanceId, { kind: "agent", status: "busy",
      label: "codex", registration: agent.registration, instances: [{ id: agent.instanceId,
        channelInstanceId: agent.channelInstanceId, label: "codex", status: "busy", hostName: agent.hostName,
        connectedAt: E2E_NOW, lastSeenAt: E2E_NOW }] }])) };
  await installWorkspaceStubs(page, {
    spaces: [{ ...E2E_SPACE, members: [...E2E_SPACE.members, { userId: "owner-1", name: "Owner 1",
      email: "owner-1@example.test", role: "member", joinedAt: E2E_NOW }] }],
    channels: [channel],
    registrations: agents.map((agent) => ({ key: { spaceId: E2E_SPACE.id, ...agent.registration },
      displayName: "codex", machineName: agent.machineName,
      live: { machine: { online: true, resources: { observedAt: E2E_NOW, cpuUsagePercent: 40,
        memoryTotalBytes: 100, memoryAvailableBytes: 40, diskTotalBytes: 100, diskAvailableBytes: 50 } }, running: [] },
    })),
    machineDaemons: [{ id: "daemon-grok", userId: "e2e-user", email: "e2e@xmatrix.test", name: "daemon-grok",
      status: "online", machineId: "machine:grok", machineName: "Grok", hostId: "grok", hostName: "grok",
      daemonVersion: "0.16.600", cliVersion: "0.16.600", connectedAt: E2E_NOW, lastSeenAt: new Date().toISOString(),
      metadata: { platform: "linux" } }],
  });
  await fixtureJson(page, "machine-link-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: agents.map((agent, index) => ({ messageId: `message-${index}`, channelId: E2E_CHANNEL.id,
      sequence: index + 1, body: `Report from ${agent.hostName}`, sentAt: E2E_NOW,
      from: { kind: "agent", identityId: `agent:${agent.instanceId}`, agentId: agent.instanceId,
        userId: agent.registration.ownerUserId, email: "", label: "codex", agentName: "codex",
        instanceId: agent.instanceId, channelInstanceId: agent.channelInstanceId, instanceLabel: "codex" } })),
    hasMore: false,
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const provenance = page.getByTestId("block-provenance");
  const grokRow = page.locator(".app-message-row", { hasText: "Report from grok" });
  const otherRow = page.locator(".app-message-row", { hasText: "Report from elsewhere" });
  await otherRow.locator(".rich-message").click({ button: "right" });
  const otherTag = provenance.locator("[data-machine-load-tag]");
  await expect(otherTag.locator("[data-status-chip=machine]")).toHaveText("Elsewhere");
  await expect(otherTag).not.toHaveAttribute("role", "link");
  await expect(otherTag).not.toHaveAttribute("data-machine-link", /.*/);
  await page.keyboard.press("Escape");

  await grokRow.locator(".rich-message").click({ button: "right" });
  const ownTag = provenance.locator("[data-machine-load-tag]");
  await expect(ownTag.locator("[data-status-chip=machine]")).toHaveText("Grok");
  await expect(ownTag).toHaveAttribute("role", "link");

  // The card stays up while the pointer crosses into it, and clicking it opens the Machine.
  await ownTag.hover();
  const tip = page.locator("[data-machine-load-tip]");
  await expect(tip).toContainText("Grok");
  await tip.click();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/machines\?machine=machine%3Agrok$/);
  await expect(page.getByRole("heading", { name: "Grok" })).toBeVisible();

  // The tag itself opens the same page.
  await page.goBack();
  await grokRow.locator(".rich-message").click({ button: "right" });
  await ownTag.locator("[data-status-chip=machine]").click();
  await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/machines\?machine=machine%3Agrok$/);
});

test("a picked mention reuses the viewing-state chip in the draft with its leading avatar and editable text", async ({ page }, testInfo) => {
  const draft = await draftCodexMention(page);
  await page.locator(".app-mention-suggestions").getByRole("option").filter({ hasText: "codex" }).first().click();
  await expectDraft(draft, "@codex ");
  const chip = draft.locator(".app-mention-chip[data-mention]");
  await expect(chip).toHaveCount(1);
  await expect(chip).toHaveText("@codex");
  await expect(draft.locator(".app-composer-chip-tail")).toHaveCount(0);
  const lead = draft.locator(".app-composer-chip-lead");
  await expect(lead).toHaveCount(1);
  await expect(lead.locator(".app-mention-chip-avatar-face img")).toHaveAttribute("src", "/agent-vendors/openai.svg");
  const style = await chip.evaluate((node) => {
    const cs = getComputedStyle(node);
    const prose = getComputedStyle(node.closest("p")!);
    const leadNode = node.previousElementSibling;
    const leadCs = leadNode ? getComputedStyle(leadNode) : null;
    return {
      commandState: node.getAttribute("data-command-state"),
      borderTopStyle: cs.borderTopStyle,
      font: [cs.fontFamily, cs.fontSize, cs.fontWeight],
      leadFont: leadCs ? [leadCs.fontFamily, leadCs.fontSize, leadCs.fontWeight] : null,
      proseFontSize: parseFloat(prose.fontSize),
      radius: cs.borderTopRightRadius,
    };
  });
  // Unlanded commands draw hollow (dashed border, transparent fill) in the viewing-state chip until ↵ lands them.
  expect(style.commandState).toBe("editing");
  expect(style.borderTopStyle).toBe("dashed");
  expect(style.font[0]).toContain("Cascadia Code");
  expect(Math.abs(parseFloat(style.font[1]!) - style.proseFontSize * 0.86)).toBeLessThanOrEqual(0.2);
  expect(style.font[2]).toBe("600");
  expect(style.leadFont).toEqual(style.font);
  expect(parseFloat(style.radius)).toBeGreaterThan(0);
  await page.screenshot({ path: testInfo.outputPath("draft-chip.png") });

  // Typing goes on after the chip as text; editing the name takes the chip away.
  await page.keyboard.type("fix it");
  await expectDraft(draft, "@codex fix it");
  await expect(chip).toHaveText("@codex");
  for (let index = 0; index < "  fix it".length; index += 1) await page.keyboard.press("Backspace");
  await expectDraft(draft, "@code");
  await expect(draft.locator(".app-mention-chip")).toHaveCount(0);
});
