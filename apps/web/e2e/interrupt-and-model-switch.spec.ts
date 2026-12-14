import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { fixtureRequestBodies, fixtureRequests } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_MOBILE_CONTEXT,
  E2E_SPACE,
  E2E_USER_SENDER,
  FIXTURE_AGENT_REGISTRATION,
  fixtureJson,
  installWorkspaceStubs,
  openChannelDetails,
  routeHumanSocket,
} from "./workspace-fixtures";

const SEND_RULE = "interrupt-model-send";
const DIRECT_INTERRUPT_RULE = "direct-interrupt-api";
const RECONCILE_RULE = "collaborators-reconcile-api";

const MODELS = [
  {
    id: "claude-sonnet-4-6",
    model: "claude-sonnet-4-6",
    displayName: "Sonnet 4.6",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [{ reasoningEffort: "medium" }, { reasoningEffort: "high" }],
  },
  {
    id: "claude-opus-4-6",
    model: "claude-opus-4-6",
    displayName: "Opus 4.6",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [{ reasoningEffort: "medium" }, { reasoningEffort: "high" }],
  },
];

const COMMANDS = [
  { token: "/model", label: "Switch model", mode: "typed", argumentSource: "agent-models" },
  { token: "/effort", label: "Effort", mode: "typed", argumentSource: "agent-efforts" },
];

function makeBusyInstance(overrides: Record<string, unknown> = {}) {
  const nowIso = new Date().toISOString();
  return {
    id: "instance-claude-1",
    channelInstanceId: "1",
    label: "claude:1",
    channelId: E2E_CHANNEL.id,
    connectedAt: nowIso,
    lastSeenAt: nowIso,
    status: "busy" as const,
    intent: "Running verification",
    model: "claude-sonnet-4-6",
    effort: "medium",
    models: MODELS,
    commands: COMMANDS,
    capabilities: ["turn_interrupt_v1", "queued_control_switch_v1"],
    statusChips: [
      { id: "model", label: "Model", value: "Sonnet 4.6" },
      { id: "effort", label: "Effort", value: "medium" },
    ],
    ...overrides,
  };
}

async function setupInterruptAndModelChannel(
  page: Page,
  instances: ReturnType<typeof makeBusyInstance>[],
) {
  const nowIso = new Date().toISOString();
  const baseMessage = {
    messageId: "msg-root-1",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: "请跑完测试并汇报。",
    sentAt: new Date(Date.now() - 30_000).toISOString(),
    from: E2E_USER_SENDER,
    reactions: [],
    annotations: [],
    attachments: [],
  };

  const makeAgent = (list: ReturnType<typeof makeBusyInstance>[]) => ({
    id: "agent:claude",
    userId: "e2e-user",
    name: "claude",
    type: "claude",
    lifetime: "long",
    email: "claude@xmatrix.test",
    metadata: {},
    connectedAt: nowIso,
    lastSeenAt: nowIso,
    status: "busy" as const,
    channelId: E2E_CHANNEL.id,
    instances: list,
  });

  const makeChannel = (list: ReturnType<typeof makeBusyInstance>[]) => ({
    ...E2E_CHANNEL,
    messageCount: 1,
    historyHeadSequence: 1,
    lastMessageSequence: 1,
    updatedAt: nowIso,
    memberPresence: {
      "agent:claude": {
        registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent" as const,
        status: "busy" as const,
        label: "claude",
        instances: list,
      },
    },
  });

  let sendSocket: ((frame: unknown) => void) | null = null;

  await routeHumanSocket(page, (frame, reply) => {
    switch (frame.type) {
      case "ping":
        reply({ type: "pong", requestId: frame.requestId });
        break;
      case "human_connect":
        sendSocket = reply;
        reply({ type: "agent_list", agents: [makeAgent(instances)] });
        break;
      case "user_focus_channel": {
        const messages = frame.channelId === E2E_CHANNEL.id ? [baseMessage] : [];
        reply({ type: "channel_history", requestId: frame.requestId, channelId: frame.channelId, messages, hasMore: false });
        break;
      }
      default:
        break;
    }
  });

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [makeChannel(instances)] });
  await fixtureJson(page, "interrupt-invocations", "**/api/xmatrix/channels/*/agent-launches/query", {
    launches: [], rejections: [], continuations: [], executions: [], stops: [], nextCursor: null,
  });
  await fixtureJson(page, "interrupt-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [baseMessage],
    hasMore: false,
  });
  await fixtureJson(page, DIRECT_INTERRUPT_RULE, "**/api/xmatrix/**/interrupt", {}, { method: "POST" });
  await fixtureJson(page, SEND_RULE, `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`, {}, { method: "POST" });
  await fixtureJson(
    page,
    RECONCILE_RULE,
    `**/api/xmatrix/channels/${E2E_CHANNEL.id}/collaborators/reconcile`,
    { ok: true, applied: [{ status: "applied" }], errors: [] },
    { method: "POST" },
  );

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-message-timeline").getByText(baseMessage.body)).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => sendSocket !== null, { timeout: 10_000 }).toBe(true);
  const send = sendSocket!;

  const postedBodies = async (): Promise<string[]> => {
    const records = await fixtureRequestBodies(page, SEND_RULE);
    return records.map((record) => String(record.body ?? ""));
  };

  const reconcileBodies = async () => fixtureRequestBodies(page, RECONCILE_RULE);

  const expectLastReconcileAction = async (action: {
    kind: "stop" | "interrupt";
    target: string;
    ordinal: number;
    instanceId: string;
  }) => {
    await expect.poll(async () => (await reconcileBodies()).at(-1)).toEqual({ action });
  };

  const pushInstance = (updated: ReturnType<typeof makeBusyInstance>) => {
    const nextList = instances.map((item) => (item.id === updated.id ? updated : item));
    send({ type: "enhanced_presence", agent: makeAgent(nextList) });
    send({ type: "channel_updated", channel: makeChannel(nextList) });
  };

  return { postedBodies, reconcileBodies, expectLastReconcileAction, send, pushInstance };
}

test.describe("desktop collaborator inline stop, popover interrupt, and declarative model switch", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("right-rail quick hover action is Stop (with inline confirm) for busy & idle rows, Interrupt stays in details toolbar, and model tag reconciles declaratively", async ({ page }) => {
    const supportedBusy = makeBusyInstance();
    const unsupportedBusy = makeBusyInstance({
      id: "instance-claude-2",
      channelInstanceId: "2",
      label: "claude:2",
      capabilities: [],
    });
    const idleInstance = makeBusyInstance({
      id: "instance-claude-3",
      channelInstanceId: "3",
      label: "claude:3",
      status: "idle",
      intent: undefined,
    });
    const { postedBodies, reconcileBodies, expectLastReconcileAction, send, pushInstance } =
      await setupInterruptAndModelChannel(page, [supportedBusy, unsupportedBusy, idleInstance]);

    // Working cursor on block must NEVER carry an interrupt or stop button.
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: "instance-claude-1", name: "claude:1" },
        blockId: "msg-root-1",
        verb: "running",
        object: "pnpm test",
        since: Date.now() - 5_000,
      },
    });
    const cursorCaret = page.locator('[data-working-cursor-caret="true"]').first();
    await expect(cursorCaret).toBeVisible();
    await expect(cursorCaret.locator('[data-action="interrupt"], [data-action="stop"], [data-testid="rail-agent-stop-button"], [data-testid="rail-agent-interrupt-button"]')).toHaveCount(0);

    const rail = await openChannelDetails(page);
    const row1 = rail.locator('[data-rail-agent="instance-claude-1"]');
    const row2 = rail.locator('[data-rail-agent="instance-claude-2"]');
    const row3 = rail.locator('[data-rail-agent="instance-claude-3"]');

    // 1. Collaborator rows surface inline Stop (Square icon), NOT inline Pause/Interrupt.
    await expect(rail.getByTestId("rail-agent-interrupt-button")).toHaveCount(0);
    const stopBtn1 = row1.getByTestId("rail-agent-stop-button");
    await row1.hover();
    await expect(stopBtn1).toBeVisible();
    await expect(stopBtn1.locator("svg.lucide-square")).toHaveCount(1);
    await expect(stopBtn1.locator("svg.lucide-pause")).toHaveCount(0);

    // First click arms inline Stop without sending a request; Escape disarms it cleanly.
    await stopBtn1.click();
    await expect(stopBtn1).toHaveAttribute("data-armed", "true");
    await expect(stopBtn1).toContainText("Confirm");
    expect(await reconcileBodies()).toHaveLength(0);
    await page.keyboard.press("Escape");
    await expect(stopBtn1).not.toHaveAttribute("data-armed", "true");
    expect(await reconcileBodies()).toHaveLength(0);

    // Arm + confirm triggers declarative stop via collaborators/reconcile (zero chat messages).
    await row1.hover();
    await stopBtn1.click();
    await expect(stopBtn1).toHaveAttribute("data-armed", "true");
    await stopBtn1.click();
    await expectLastReconcileAction({ kind: "stop", target: "claude:1", ordinal: 1, instanceId: "instance-claude-1" });

    // Idle collaborator rows also offer the same inline Stop quick action on hover.
    const stopBtn3 = row3.getByTestId("rail-agent-stop-button");
    await row3.hover();
    await expect(stopBtn3).toBeVisible();
    await stopBtn3.click();
    await expect(stopBtn3).toHaveAttribute("data-armed", "true");
    await stopBtn3.click();
    await expectLastReconcileAction({ kind: "stop", target: "claude:3", ordinal: 3, instanceId: "instance-claude-3" });

    // 2. Unsupported CLI instance (capabilities without turn_interrupt_v1): Interrupt in details toolbar is disabled with hint.
    await row2.locator('[data-rail-agent-details-trigger="instance-claude-2"]').click();
    const popover2 = rail.locator('[data-rail-agent-popover="instance-claude-2"]');
    const unsupportedInterrupt = popover2.locator('[data-action="interrupt"]');
    await expect(unsupportedInterrupt).toBeDisabled();
    await expect(unsupportedInterrupt).toHaveAttribute("data-interrupt-unsupported", "true");
    await expect(unsupportedInterrupt).toHaveAttribute("title", "需要升级 CLI，或使用停止按钮");
    await page.keyboard.press("Escape");

    // 3. Supported busy instance: Interrupt stays available in the details toolbar and reconciles declaratively.
    await row1.locator('[data-rail-agent-details-trigger="instance-claude-1"]').click();
    const popover1 = rail.locator('[data-rail-agent-popover="instance-claude-1"]');
    const supportedInterrupt = popover1.locator('[data-action="interrupt"]');
    await expect(supportedInterrupt).toBeEnabled();
    await supportedInterrupt.click();
    await expectLastReconcileAction({ kind: "interrupt", target: "claude:1", ordinal: 1, instanceId: "instance-claude-1" });
    expect(await fixtureRequests(page, DIRECT_INTERRUPT_RULE)).toEqual([]);

    // 4. Model tag switches declaratively via popover listbox, and queued switch settles in place.
    await row1.locator('[data-rail-agent-details-trigger="instance-claude-1"]').click();
    await expect(popover1).toBeVisible();
    await popover1.locator('[data-agent-tag-chip="model"] button').click();
    const modelPopover = page.locator('[data-agent-tag-selector-popover="model"]');
    await expect(modelPopover).toBeVisible();
    await modelPopover.locator('[data-agent-tag-option="claude-opus-4-6"]').click();
    await expect.poll(async () => {
      const last = (await reconcileBodies()).at(-1) as { declaration?: string } | undefined;
      return last?.declaration ?? "";
    }).toContain("model:claude-opus-4-6");
    expect(await postedBodies()).toEqual([]);

    pushInstance(makeBusyInstance({ pendingModel: "claude-opus-4-6" }));
    await expect(popover1.locator('[data-agent-tag-chip="model"]')).toContainText("Sonnet 4.6 → Opus 4.6");
    await page.keyboard.press("Escape");
    await expect(row1.getByTestId("rail-agent-pending-model")).toHaveText("Sonnet 4.6 → Opus 4.6");

    pushInstance(makeBusyInstance({
      model: "claude-opus-4-6",
      pendingModel: undefined,
      statusChips: [
        { id: "model", label: "Model", value: "Opus 4.6" },
        { id: "effort", label: "Effort", value: "medium" },
      ],
    }));
    await expect(row1.getByTestId("rail-agent-pending-model")).toHaveCount(0);

    // 5. Closing every collaborator (leaving terminal offline instance_records and zero online instances)
    //    clears the document cursor immediately and ignores any subsequent stale working_presence replay.
    const nowIso = new Date().toISOString();
    send({
      type: "instance_records",
      records: [supportedBusy, unsupportedBusy, idleInstance].map((inst) => ({
        id: inst.id,
        channelId: E2E_CHANNEL.id,
        channelInstanceId: inst.channelInstanceId,
        label: inst.label,
        agentName: "claude",
        status: "offline",
        registration: FIXTURE_AGENT_REGISTRATION,
        connectedAt: inst.connectedAt,
        lastSeenAt: nowIso,
        revision: { version: 2, sequence: 1 },
      })),
    });
    await expect(page.locator('[data-working-cursor-caret="true"]')).toHaveCount(0);
    await expect(page.locator('[data-working-cursor-flag="true"]')).toHaveCount(0);

    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: "instance-claude-1", name: "claude:1" },
        blockId: "msg-root-1",
        verb: "idle",
        since: Date.now(),
      },
    });
    await page.waitForTimeout(150);
    await expect(page.locator('[data-working-cursor-caret="true"]')).toHaveCount(0);
    await expect(page.locator('[data-working-cursor-flag="true"]')).toHaveCount(0);
  });
});

test.describe("mobile 390px collaborator controls", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("390px mobile hides inline stop to avoid accidental taps and offers interrupt + stop in expanded toolbar", async ({ page }) => {
    const busy = makeBusyInstance({ pendingModel: "claude-opus-4-6" });
    const { postedBodies, expectLastReconcileAction } =
      await setupInterruptAndModelChannel(page, [busy]);

    // Duplicate mobile run status bar is removed; open channel details overlay from the header.
    await expect(page.getByTestId("mobile-run-status-bar")).toHaveCount(0);
    await openChannelDetails(page);
    const row1 = page.locator('[data-rail-agent="instance-claude-1"]');
    await expect(row1).toBeVisible();
    await expect(row1.getByTestId("rail-agent-pending-model")).toHaveText("Sonnet 4.6 → Opus 4.6");

    // Touch hides the 24px inline Stop icon next to `...` to prevent mis-taps; Stop & Interrupt live in the expanded toolbar.
    await expect(row1.getByTestId("rail-agent-interrupt-button")).toHaveCount(0);
    await expect(row1.getByTestId("rail-agent-stop-button")).toBeHidden();
    await row1.locator('[data-rail-agent-details-trigger="instance-claude-1"]').click();
    const popover = page.locator('[data-rail-agent-popover="instance-claude-1"]');
    const toolbarInterrupt = popover.locator('[data-action="interrupt"]');
    await expect(toolbarInterrupt).toBeVisible();
    await toolbarInterrupt.click();
    await expectLastReconcileAction({ kind: "interrupt", target: "claude:1", ordinal: 1, instanceId: "instance-claude-1" });

    await row1.locator('[data-rail-agent-details-trigger="instance-claude-1"]').click();
    const toolbarStop = popover.locator('[data-action="stop"]');
    await expect(toolbarStop).toBeVisible();
    await toolbarStop.click();
    await expect(toolbarStop).toHaveAttribute("data-armed", "true");
    await toolbarStop.click();
    await expectLastReconcileAction({ kind: "stop", target: "claude:1", ordinal: 1, instanceId: "instance-claude-1" });
    expect(await postedBodies()).toEqual([]);
  });
});
