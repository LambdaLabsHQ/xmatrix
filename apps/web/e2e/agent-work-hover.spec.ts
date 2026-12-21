import { stubLiveMessage } from "./live-message-fixture";
import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import { type Locator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies } from "./in-page-api-fixtures";
import { E2E_CHANNEL, E2E_MOBILE_CONTEXT, E2E_NOW, E2E_SPACE, openChannelDetails, openWorkspaceWithStubs } from "./workspace-fixtures";

const DESKTOP_HOVER_CONTEXT = {
  deviceScaleFactor: 2,
  hasTouch: false,
  isMobile: false,
  viewport: { height: 900, width: 1440 },
};

test.use(DESKTOP_HOVER_CONTEXT);

const ACTIVE_AGENT_CHANNEL = {
  ...E2E_CHANNEL,
  memberPresence: {
    "agent:codex": { registration: FIXTURE_AGENT_REGISTRATION,
      kind: "agent",
      status: "busy",
      label: "Codex",
      activity: "Reviewing hover controls",
      instances: [
        {
          id: "instance-codex-1",
          channelInstanceId: "1",
          label: "codex:1",
          connectedAt: E2E_NOW,
          lastSeenAt: E2E_NOW,
          status: "busy",
          activity: "Reviewing hover controls",
          gitBranch: "fix/redesign-hover-interaction",
        },
      ],
    },
  },
};

async function openActiveAgentWorkspace(page: Page) {
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [ACTIVE_AGENT_CHANNEL],
  });
}

for (const mobile of [false, true]) {
  test.describe(`failed-turn controls ${mobile ? "mobile" : "desktop"}`, () => {
    test.use({
      ...(mobile ? E2E_MOBILE_CONTEXT : DESKTOP_HOVER_CONTEXT),
      deviceScaleFactor: 2,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    });
    test("failed-turn controls and usage limit live in the Agents panel on both desktop and mobile", async ({ page }, testInfo) => {
      const presence = ACTIVE_AGENT_CHANNEL.memberPresence["agent:codex"];
      const instance = presence.instances[0];
      await openWorkspaceWithStubs(page, {
        spaces: [E2E_SPACE],
        channels: [{
          ...ACTIVE_AGENT_CHANNEL,
          memberPresence: {
            "agent:codex": {
              ...presence,
              status: "online",
              instances: [{
                ...instance,
                status: "online",
                usage: {
                  quotaState: "observed",
                  quotaSource: "provider_api",
                  quotaObservedAt: new Date().toISOString(),
                  quotaUsages: [{ label: "5h", usedPercent: 100 }],
                  quotaAccount: { allowed: false },
                },
                runtimeState: { status: "idle", issue: { kind: "failed", sinceMillis: Date.now() - 480_000 } },
              }],
            },
          },
        }],
      });

      if (mobile) {
        await page.locator(".app-mobile-channel-list-pane")
          .getByText(ACTIVE_AGENT_CHANNEL.name || "general", { exact: true }).first().tap();
        await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
        await expect(page.locator(".app-channel-bottom-dock")).toHaveCount(0);
        const moreButton = page.locator(".app-mobile-channel-more-button");
        await expect(moreButton).toHaveAttribute("data-agent-attention", "1");
        await moreButton.tap();
      } else {
        await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
        await expect(page.locator(".app-channel-bottom-dock")).toHaveCount(0);
      }

      const panel = await openChannelDetails(page);
      const issue = panel.locator("[data-runtime-issue='failed']");
      await expect(issue).toContainText("Turn failed");
      await panel.locator('[data-rail-agent-details-trigger]').first().click();
      const toolbar = panel.getByRole("toolbar", { name: "Controls for codex:1" });
      await expect(panel.locator('[title*="Usage limit reached: provider refuses requests"]').first()).toBeVisible();
      await expect(toolbar.getByRole("button", { name: "Hand off codex:1" })).toBeEnabled();
      await expect(toolbar.getByRole("button", { name: "Reborn codex:1" })).toBeEnabled();
      await toolbar.getByRole("button", { name: "Stop codex:1" }).click();
      await expect(toolbar.getByRole("button", { name: "Confirm stop codex:1" })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`failed-turn-${mobile ? "mobile" : "desktop"}.png`) });
    });
  });
}

test("Antigravity Opus card displays only its Claude & GPT quota pool, including untouched epoch-zero windows", async ({ page }) => {
  const futureReset = new Date(Date.now() + 3 * 86_400_000).toISOString();
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{
      ...ACTIVE_AGENT_CHANNEL,
      memberPresence: {
        "agent:antigravity": {
          registration: { ...FIXTURE_AGENT_REGISTRATION, harness: "antigravity" },
          kind: "agent",
          status: "busy",
          label: "antigravity",
          instances: [{
            id: "instance-agy-1",
            channelInstanceId: "1",
            label: "antigravity:1",
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
            status: "busy",
            model: "claude-opus-5-5-low",
            models: [
              { id: "gemini-4-neon-high", model: "gemini-4-neon-high", displayName: "Gemini 4 Neon (High)", quotaScopes: ["Gemini"], isDefault: true },
              { id: "claude-opus-5-5-low", model: "claude-opus-5-5-low", displayName: "Claude Opus 5.5 (Low)", quotaScopes: ["Claude & GPT"] },
            ],
            usage: {
              quotaState: "observed",
              quotaSource: "provider_api",
              quotaObservedAt: new Date().toISOString(),
              quotaUsages: [],
              scopedQuotaUsages: [
                { label: "1w", percent: 100, scope: "Gemini", resetAt: futureReset },
                { label: "5h", percent: 0, scope: "Claude & GPT", resetAt: "1970-01-01T00:00:00Z" },
                { label: "1w", percent: 0, scope: "Claude & GPT", resetAt: "1970-01-01T00:00:00Z" },
              ],
            },
          }],
        },
      },
    }],
  });

  const panel = await openChannelDetails(page);
  await panel.locator('[data-rail-agent-details-trigger="instance-agy-1"]').click();
  const chips = panel.locator("[data-live-agent-header-chips]");
  await expect(chips.getByText("Claude & GPT · 5h")).toBeVisible();
  await expect(chips.getByText("Claude & GPT · 1w")).toBeVisible();
  await expect(chips.getByText("Gemini · 1w")).toHaveCount(0);
});

test("opening Trace from the Agents rail exposes live lifecycle controls in the dialog header", async ({ page }, testInfo) => {
  await openActiveAgentWorkspace(page);
  const rail = await openChannelDetails(page);
  const avatar = rail.getByRole("button", { name: "Open @Codex:1 instance details" });
  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
  await avatar.click();

  const dialog = page.locator(".app-agent-instance-window");
  await expect(dialog).toBeVisible();
  const toolbar = dialog.getByRole("toolbar", { name: "Controls for codex:1" });
  await expect(toolbar.getByRole("button", { name: "Reborn codex:1" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Hand off codex:1" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Stop codex:1" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("trace-window-controls.png") });

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("Stop asks in place and reconciles declaratively on the second press without posting chat commands", async ({ page }) => {
  await openActiveAgentWorkspace(page);
  const { toolbar } = await openCodexControlsWithSend(page, "stop-send");
  await toolbar.getByRole("button", { name: "Stop codex:1" }).click();

  // The first press only arms the button; nothing is sent and no dialog opens.
  const confirm = toolbar.getByRole("button", { name: "Confirm stop codex:1" });
  await expect(confirm).toHaveText("Confirm");
  await expect(page.locator(".app-agent-instance-window")).toHaveCount(0);
  expect(await fixtureRequestBodies(page, "stop-send")).toEqual([]);
  expect(await fixtureRequestBodies(page, "stop-send-reconcile")).toEqual([]);

  // Pressing Escape disarms it.
  await page.keyboard.press("Escape");
  await expect(toolbar.getByRole("button", { name: "Stop codex:1" })).toHaveText("Stop");

  await toolbar.getByRole("button", { name: "Stop codex:1" }).click();
  await confirm.click();
  await expect(page.getByText("This instance has no channel address to stop.")).toHaveCount(0);
  await expect.poll(async () => fixtureRequestBodies(page, "stop-send-reconcile")).toEqual([
    expect.objectContaining({
      action: expect.objectContaining({ kind: "stop", ordinal: 1, instanceId: "instance-codex-1" }),
    }),
  ]);
  expect(await fixtureRequestBodies(page, "stop-send")).toEqual([]);
});

test("Reborn asks in place and reconciles declaratively on the second press without posting chat commands", async ({ page }) => {
  // Colours are read at once, so skip the 120ms tint transition.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openActiveAgentWorkspace(page);
  const { toolbar } = await openCodexControlsWithSend(page, "reborn-send");
  await toolbar.getByRole("button", { name: "Reborn codex:1" }).click();

  const confirm = toolbar.getByRole("button", { name: "Confirm reborn codex:1" });
  await expect(confirm).toHaveText("Confirm");
  expect(await fixtureRequestBodies(page, "reborn-send")).toEqual([]);
  expect(await fixtureRequestBodies(page, "reborn-send-reconcile")).toEqual([]);
  // An armed Reborn wears Stop's armed colour, not its own hover tint.
  // Wait for any CSS color transition to finish before sampling computed styles.
  const paint = (button: Locator) => button.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished.catch(() => {})));
    const style = getComputedStyle(element);
    return [style.color, style.backgroundColor];
  });
  const armedRebornPaint = await paint(confirm);

  // Arming Stop disarms Reborn: one armed control at a time.
  await toolbar.getByRole("button", { name: "Stop codex:1" }).click();
  await expect(toolbar.getByRole("button", { name: "Reborn codex:1" })).toHaveText("Reborn");
  await expect.poll(() => paint(toolbar.getByRole("button", { name: "Confirm stop codex:1" }))).toEqual(armedRebornPaint);

  await toolbar.getByRole("button", { name: "Reborn codex:1" }).click();
  await confirm.click();
  await expect.poll(async () => fixtureRequestBodies(page, "reborn-send-reconcile")).toEqual([
    expect.objectContaining({
      action: expect.objectContaining({ kind: "reborn", ordinal: 1, instanceId: "instance-codex-1" }),
    }),
  ]);
  expect(await fixtureRequestBodies(page, "reborn-send")).toEqual([]);
});

/** Records Channel sends and declarative collaborator reconciles under `key`, and locates codex:1's rail controls. */
async function openCodexControlsWithSend(page: Page, key: string) {
  await fixtureJson(page, key, new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/messages$`, "u"),
    { message: { messageId: `m-${key}` } }, { method: "POST" });
  await fixtureJson(page, `${key}-reconcile`, new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/collaborators/reconcile$`, "u"),
    { ok: true, applied: [{ status: "applied" }] }, { method: "POST" });
  const rail = await openChannelDetails(page);
  await rail.locator('[data-rail-agent-details-trigger]').first().click();
  const toolbar = rail.getByRole("toolbar", { name: "Controls for codex:1" });
  await expect(toolbar).toBeVisible();
  return { rail, toolbar };
}

const HANDOFF_TEST_REGISTRATIONS = [
  {
    key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-laptop", harness: "claude" },
    machineName: "Laptop",
    models: ["claude-opus-4-6"],
    modelCatalog: [{ model: "claude-opus-4-6", efforts: [{ value: "high" }, { value: "max" }] }],
  },
  {
    key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-server", harness: "codex" },
    machineName: "Server",
    models: ["gpt-5.4"],
    modelCatalog: [{ model: "gpt-5.4", efforts: [{ value: "medium" }] }],
  },
];

async function openHandoffWorkspace(page: Page) {
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [ACTIVE_AGENT_CHANNEL],
    registrations: HANDOFF_TEST_REGISTRATIONS,
  });
}

test("Handoff opens an inline successor picker, reconciles declaratively without touching the composer, and shows inline refusal errors", async ({ page }) => {
  await openHandoffWorkspace(page);
  const { rail, toolbar } = await openCodexControlsWithSend(page, "handoff-send");
  const composer = page.locator('[data-live-block-editor="insert"]').first();
  await toolbar.getByRole("button", { name: "Hand off codex:1" }).click();

  const picker = rail.getByTestId("handoff-target-picker");
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("option", { name: /^Auto\b/ })).toBeVisible();
  await expect(picker.getByRole("option", { name: /@claude/ })).toBeVisible();

  await picker.getByRole("option", { name: /@claude/ }).click();

  await expect.poll(async () => fixtureRequestBodies(page, "handoff-send-reconcile")).toEqual([
    expect.objectContaining({
      action: expect.objectContaining({
        kind: "handoff",
        ordinal: 1,
        instanceId: "instance-codex-1",
        to: expect.objectContaining({ agent: "claude", ordinal: 1 }),
      }),
    }),
  ]);
  expect(await fixtureRequestBodies(page, "handoff-send")).toEqual([]);
  await expect(composer).toHaveText("");
});

test("Handoff picker stays open and shows an inline error when Hub refuses the handoff", async ({ page }) => {
  await openHandoffWorkspace(page);
  await fixtureJson(
    page,
    "handoff-refused-reconcile",
    new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/collaborators/reconcile$`, "u"),
    {
      ok: false,
      applied: [{ kind: "handoff", target: "codex:1", status: "error", code: "handoff_kept_quota_exhausted", detail: "handoff_kept_quota_exhausted" }],
    },
    { method: "POST" },
  );
  const rail = await openChannelDetails(page);
  await rail.locator('[data-rail-agent-details-trigger]').first().click();
  await rail.getByRole("button", { name: "Hand off codex:1" }).click();

  const picker = rail.getByTestId("handoff-target-picker");
  await picker.getByRole("option", { name: /^Auto\b/ }).click();
  await expect(picker).toBeVisible();
  const errorBanner = picker.getByTestId("handoff-error");
  await expect(errorBanner).toBeVisible();
  await expect(errorBanner).not.toContainText("handoff_kept_quota_exhausted");
});

test("a complete address wakes immediately and a later legacy suffix never dispatches a handoff", async ({ page }) => {
  await openHandoffWorkspace(page);
  await fixtureJson(page, "legacy-reconcile", `**/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/collaborators/reconcile`,
    { ok: true, applied: [] }, { method: "POST" });
  const editor = await stubLiveMessage(page, "direct");
  await editor.click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
  await editor.pressSequentially("@Codex:");
  expect(await fixtureRequestBodies(page, "direct")).toEqual([]);
  await editor.pressSequentially("1");
  await expect(editor).toHaveAttribute("data-live-block-id", "direct");
  await editor.pressSequentially(":handoff:@");
  await expect(editor).toContainText("@Codex:1:handoff:@");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.clock.runFor(1000);
  expect(await fixtureRequestBodies(page, "direct")).toEqual([
    expect.objectContaining({ body: "@Codex:1", launch: true }),
  ]);
  expect(await fixtureRequestBodies(page, "direct-edit")).toEqual([]);
  expect(await fixtureRequestBodies(page, "legacy-reconcile")).toEqual([]);
  await page.clock.resume();
});

test("retired imperative handoff syntax opens no completion while fresh @ offers agent and condition-first completion", async ({ page }) => {
  await openHandoffWorkspace(page);
  await fixtureJson(page, "handoff-params", new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/messages$`, "u"),
    { message: { messageId: "m-handoff-params" } }, { method: "POST" });
  const composer = page.locator('[data-live-block-editor="insert"]').first();
  await composer.click();
  // A single insertion has no independently completed address along the way.
  await page.keyboard.insertText("@Codex:1:handoff:@");
  await expect(composer).toContainText("@Codex:1:handoff:@");
  expect(await fixtureRequestBodies(page, "handoff-params")).toEqual([]);
  const listbox = page.getByRole("listbox");
  await expect(listbox).toHaveCount(0);

  await composer.press("ControlOrMeta+A");
  await composer.press("Backspace");
  await composer.pressSequentially("@");
  await expect(listbox).toBeVisible();
  await expect(listbox.getByRole("option", { name: /^auto\b/ })).toBeVisible();
  const claudeOption = listbox.getByRole("option", { name: /^claude\b/ });
  await expect(claudeOption).toBeVisible();
  await expect(claudeOption).not.toContainText("offline");

  await composer.pressSequentially("Lap");
  await listbox.getByRole("option", { name: /@machine:Laptop/ }).click();
  await expect(composer).toContainText("@machine:Laptop ");
  await listbox.getByRole("option", { name: /model:claude-opus-4-6/ }).click();
  await expect(composer).toContainText("@machine:Laptop model:claude-opus-4-6 ");
  await composer.press("ControlOrMeta+Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "handoff-params")).map((body) => body.body.trim()))
    .toEqual(["@machine:Laptop model:claude-opus-4-6"]);
});

test("right-side Agent navigation is limited to a flat avatar button and hosts direct lifecycle controls", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openWorkspaceWithStubs(page, {
    spaces: [E2E_SPACE],
    channels: [ACTIVE_AGENT_CHANNEL],
    registrations: HANDOFF_TEST_REGISTRATIONS,
  });
  await fixtureJson(page, "rail-lifecycle-send", new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/messages$`, "u"),
    { message: { messageId: "m-rail-lifecycle" } }, { method: "POST" });
  await fixtureJson(page, "rail-lifecycle-reconcile", new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/collaborators/reconcile$`, "u"),
    { ok: true, applied: [{ status: "applied" }] }, { method: "POST" });

  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
  const rail = await openChannelDetails(page);
  const avatar = rail.getByRole("button", { name: "Open @Codex:1 instance details" });
  await expect(rail.locator("button.app-detail-agent-row")).toHaveCount(0);
  await expect(avatar).toBeVisible();

  await avatar.hover();
  await expect(avatar).toHaveCSS("backdrop-filter", "none");
  await expect(avatar).toHaveCSS("box-shadow", "none");
  await expect(avatar).toHaveCSS("background-image", "none");
  await expect(avatar).toHaveCSS("transform", "none");

  await avatar.focus();
  await expect(avatar).toBeFocused();
  await expect(avatar).toHaveCSS("outline-style", "solid");
  await expect(avatar).toHaveCSS("outline-width", "2px");

  await rail.locator('[data-rail-agent-details-trigger]').first().click();
  const toolbar = rail.getByRole("toolbar", { name: "Controls for codex:1" });
  await toolbar.getByRole("button", { name: "Stop codex:1" }).click();
  await expect(toolbar.getByRole("button", { name: "Confirm stop codex:1" })).toBeVisible();
  await toolbar.getByRole("button", { name: "Reborn codex:1" }).click();
  await expect(toolbar.getByRole("button", { name: "Stop codex:1" })).toBeVisible();
  await toolbar.getByRole("button", { name: "Confirm reborn codex:1" }).click();
  await expect.poll(async () => fixtureRequestBodies(page, "rail-lifecycle-reconcile")).toEqual([
    expect.objectContaining({
      action: expect.objectContaining({ kind: "reborn", ordinal: 1, instanceId: "instance-codex-1" }),
    }),
  ]);

  await toolbar.getByRole("button", { name: "Hand off codex:1" }).click();
  const picker = rail.getByTestId("handoff-target-picker");
  await expect(picker).toBeVisible();
  await picker.getByRole("option", { name: /^Auto\b/ }).click();
  await expect.poll(async () => fixtureRequestBodies(page, "rail-lifecycle-reconcile")).toEqual([
    expect.objectContaining({ action: expect.objectContaining({ kind: "reborn", ordinal: 1 }) }),
    expect.objectContaining({ action: expect.objectContaining({ kind: "handoff", ordinal: 1, to: expect.objectContaining({ agent: "auto" }) }) }),
  ]);
  expect(await fixtureRequestBodies(page, "rail-lifecycle-send")).toEqual([]);
});

test.describe("mobile agent controls", () => {
  test.use(E2E_MOBILE_CONTEXT);

  async function openMobileChannelWithSend(
    page: Page,
    key: string,
    harnesses: readonly string[],
    channels: (typeof ACTIVE_AGENT_CHANNEL)[] = [ACTIVE_AGENT_CHANNEL],
  ) {
    await openWorkspaceWithStubs(page, {
      spaces: [E2E_SPACE],
      channels,
      registrations: harnesses.map((harness) => ({
        key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness },
      })),
    });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
    await fixtureJson(page, key, new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/messages$`, "u"),
      { message: { messageId: `m-${key}` } }, { method: "POST" });
    await fixtureJson(page, `${key}-reconcile`, new RegExp(`/api/xmatrix/channels/${ACTIVE_AGENT_CHANNEL.id}/collaborators/reconcile$`, "u"),
      { ok: true, applied: [{ status: "applied" }] }, { method: "POST" });
  }

  test("mobile drawer Handoff closes the sheet and reconciles declaratively, and Stop confirmation survives WebKit blur", async ({ page }) => {
    // WebKit (iOS WKWebView / Safari) does not focus `<button>` on touch:
    // tapping a button while another inside the item holds focus blurs the
    // focused button with `relatedTarget === null` before `click`.
    await page.addInitScript(() => {
      document.addEventListener("pointerdown", (event) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest?.("button") && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
          document.activeElement.blur();
        }
      }, true);
    });
    await openMobileChannelWithSend(page, "mobile-confirm-send", ["claude", "codex", "gemini"]);

    await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
    await expect(page.locator(".app-channel-bottom-dock")).toHaveCount(0);

    const moreButton = page.locator(".app-mobile-channel-more-button");
    await moreButton.tap();
    const drawerDialog = page.getByRole("dialog", { name: "Channel details" });
    const drawer = drawerDialog.locator(".app-details");
    await drawer.locator('[data-rail-agent-details-trigger]').first().tap();
    const toolbar = drawer.getByRole("toolbar", { name: "Controls for codex:1" });
    await expect(toolbar).toBeVisible();

    // Tapping Handoff opens the inline successor picker, and choosing Auto closes the mobile sheet and reconciles declaratively.
    await toolbar.getByRole("button", { name: "Hand off codex:1" }).tap();
    const picker = drawer.getByTestId("handoff-target-picker");
    await expect(picker).toBeVisible();
    await picker.getByRole("option", { name: /^Auto\b/ }).tap();
    await expect(drawerDialog).toHaveCount(0);
    await expect.poll(async () => fixtureRequestBodies(page, "mobile-confirm-send-reconcile")).toEqual([
      expect.objectContaining({
        action: expect.objectContaining({ kind: "handoff", ordinal: 1, instanceId: "instance-codex-1", to: expect.objectContaining({ agent: "auto" }) }),
      }),
    ]);
    expect(await fixtureRequestBodies(page, "mobile-confirm-send")).toEqual([]);

    // Reopen drawer and confirm two-step Stop survives WebKit pointerdown blur.
    await moreButton.tap();
    await drawer.locator('[data-rail-agent-details-trigger]').first().tap();
    const stopBtn = drawer.getByRole("toolbar", { name: "Controls for codex:1" }).getByRole("button", { name: "Stop codex:1" });
    await stopBtn.tap();
    const confirmStop = drawer.getByRole("toolbar", { name: "Controls for codex:1" }).getByRole("button", { name: "Confirm stop codex:1" });
    await expect(confirmStop).toBeVisible();
    await confirmStop.tap();
    await expect.poll(async () => fixtureRequestBodies(page, "mobile-confirm-send-reconcile")).toEqual([
      expect.objectContaining({ action: expect.objectContaining({ kind: "handoff", ordinal: 1 }) }),
      expect.objectContaining({ action: expect.objectContaining({ kind: "stop", ordinal: 1, instanceId: "instance-codex-1" }) }),
    ]);
    expect(await fixtureRequestBodies(page, "mobile-confirm-send")).toEqual([]);
  });

  test("mobile drawer keeps controls tappable for multiple resident Agents", async ({ page }) => {
    const base = ACTIVE_AGENT_CHANNEL.memberPresence["agent:codex"];
    const first = base.instances[0];
    await openMobileChannelWithSend(page, "mobile-second-send", ["claude", "codex"], [{
      ...ACTIVE_AGENT_CHANNEL,
      memberPresence: {
        "agent:codex": {
          ...base,
          instances: [
            { ...first, runtimeState: { status: "busy", waiting: { kind: "tool", label: "Running tests", sinceMillis: Date.now() - 20_000 } } },
            { ...first, id: "instance-codex-2", channelInstanceId: "2", label: "codex:2" },
          ],
        },
      },
    }]);

    await page.locator(".app-mobile-channel-more-button").tap();
    const drawer = page.locator(".app-details");
    await drawer.locator('[data-rail-agent-details-trigger="instance-codex-2"]').tap();
    const toolbar = drawer.getByRole("toolbar", { name: "Controls for codex:2" });
    await expect(toolbar).toBeVisible();

    const stopBtn = toolbar.getByRole("button", { name: "Stop codex:2" });
    const handoffBtn = toolbar.getByRole("button", { name: "Hand off codex:2" });
    for (const button of [handoffBtn, stopBtn]) {
      const hitTarget = await button.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return Boolean(top && (el === top || el.contains(top)));
      });
      expect(hitTarget).toBe(true);
    }

    await stopBtn.tap();
    const confirmStop = toolbar.getByRole("button", { name: "Confirm stop codex:2" });
    await expect(confirmStop).toHaveText("Confirm");
    await confirmStop.tap();
    await expect.poll(async () => fixtureRequestBodies(page, "mobile-second-send-reconcile")).toEqual([
      expect.objectContaining({
        action: expect.objectContaining({ kind: "stop", ordinal: 2, instanceId: "instance-codex-2" }),
      }),
    ]);
    expect(await fixtureRequestBodies(page, "mobile-second-send")).toEqual([]);
  });
});
