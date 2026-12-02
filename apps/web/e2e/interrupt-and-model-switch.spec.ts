import type { Page } from "@playwright/test";
import { expectDraft, draftSelection } from "./composer-draft";
import { expect, test } from "./fixtures";
import { fixtureRequestBodies, fixtureRequests, fixtureRule } from "./in-page-api-fixtures";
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
  plannedBodies: string[],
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
  await fixtureRule(page, {
    id: SEND_RULE,
    pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`,
    method: "POST",
    responder: {
      kind: "sequence",
      responses: plannedBodies.map((body, idx) => ({
        status: 201,
        json: {
          message: {
            messageId: `sent-${idx + 2}`,
            channelId: E2E_CHANNEL.id,
            sequence: idx + 2,
            body,
            sentAt: new Date().toISOString(),
            from: E2E_USER_SENDER,
            reactions: [],
            annotations: [],
            attachments: [],
          },
        },
      })),
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-message-timeline").getByText(baseMessage.body)).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => sendSocket !== null, { timeout: 10_000 }).toBe(true);
  const send = sendSocket!;

  const postedBodies = async (): Promise<string[]> => {
    const records = await fixtureRequestBodies(page, SEND_RULE);
    return records.map((record) => String(record.body ?? ""));
  };

  const pushInstance = (updated: ReturnType<typeof makeBusyInstance>) => {
    const nextList = instances.map((item) => (item.id === updated.id ? updated : item));
    send({ type: "enhanced_presence", agent: makeAgent(nextList) });
    send({ type: "channel_updated", channel: makeChannel(nextList) });
  };

  const pushCommandResult = (messageId: string, key: string, payload: Record<string, unknown>) => {
    send({
      type: "observable_event",
      event: {
        id: `evt-${messageId}-${key}-${Date.now()}`,
        type: "channel_message_interactions_updated",
        channelId: E2E_CHANNEL.id,
        timestamp: new Date().toISOString(),
        metadata: {
          messageId,
          annotationId: `xmatrix.command-result:${messageId}:${key}`,
          payload,
        },
      },
    });
  };

  const assertInterruptReceipt = async (
    commandText: string,
    messageId: string,
    receiptText: string,
    expectedTone: string,
  ) => {
    await expect.poll(async () => (await postedBodies()).at(-1)).toBe(commandText);
    expect(await fixtureRequests(page, DIRECT_INTERRUPT_RULE)).toEqual([]);
    const row = page.locator(`[id="message:${messageId}"]`);
    await expect(row).toBeVisible();
    pushCommandResult(messageId, "turn-interrupt", {
      note: {
        text: receiptText,
        at: new Date().toISOString(),
        outcomes: [{ status: "interrupted", instanceId: "instance-claude-1", mentionTarget: "claude:1" }],
      },
    });
    await expect(row.getByTestId("turn-interrupt-receipt")).toHaveText(receiptText);
    await expect(row.getByTestId("turn-interrupt-receipt")).toHaveAttribute("data-receipt-tone", expectedTone);
  };

  return { postedBodies, send, pushInstance, pushCommandResult, assertInterruptReceipt };
}

test.describe("desktop interrupt and model switch command entries", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("right-rail interrupt posts @claude:1:interrupt with receipt, unsupported CLI is disabled, and model tag prefills draft + queued switch settles in place", async ({ page }) => {
    const supported = makeBusyInstance();
    const unsupported = makeBusyInstance({
      id: "instance-claude-2",
      channelInstanceId: "2",
      label: "claude:2",
      capabilities: [],
    });
    const { postedBodies, send, pushInstance, pushCommandResult, assertInterruptReceipt } =
      await setupInterruptAndModelChannel(
        page,
        [supported, unsupported],
        ["@claude:1:interrupt", "@claude:1 /model claude-opus-4-6"],
      );

    // Working cursor on block must NEVER carry an interrupt button.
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
    await expect(cursorCaret.locator('[data-action="interrupt"], [data-action="stop"], [data-testid="rail-agent-interrupt-button"]')).toHaveCount(0);

    // 1. Unsupported CLI instance (capabilities without turn_interrupt_v1): Interrupt button is disabled with hint.
    const rail = await openChannelDetails(page);
    const row2 = rail.locator('[data-rail-agent="instance-claude-2"]');
    const unsupportedBtn = row2.getByTestId("rail-agent-interrupt-button");
    await expect(unsupportedBtn).toBeDisabled();
    await expect(unsupportedBtn).toHaveAttribute("data-interrupt-unsupported", "true");
    await expect(unsupportedBtn).toHaveAttribute("title", "需要升级 CLI，或使用 /stop");

    // 2. Supported busy instance: clicking right-rail Interrupt posts visible `@claude:1:interrupt` (never POST .../interrupt).
    const row1 = rail.locator('[data-rail-agent="instance-claude-1"]');
    await row1.hover();
    await row1.getByTestId("rail-agent-interrupt-button").click();
    await assertInterruptReceipt(
      "@claude:1:interrupt",
      "sent-2",
      "已中断 @claude:1 的当前轮，实例仍在运行（空闲待命）。",
      "success",
    );

    // 3. Clicking the model tag prefills `@claude:1 /model ` into the tail draft, opens completion, and does NOT auto-send.
    const countBeforeModelClick = (await postedBodies()).length;
    await row1.locator('[data-rail-agent-details-trigger="instance-claude-1"]').click();
    const popover = rail.locator('[data-rail-agent-popover="instance-claude-1"]');
    await expect(popover.locator('[role="listbox"]')).toHaveCount(0);
    await popover.getByRole("button", { name: /Change model/i }).click();

    // No inline mini-form opened; tail draft holds `@claude:1 /model ` with completion list open and zero auto-send.
    await expect(rail.locator('[role="listbox"]')).toHaveCount(0);
    const composer = page.getByRole("textbox", { name: "Write in document" });
    await expectDraft(composer, "@claude:1 /model ");
    const selection = await draftSelection(composer);
    expect(selection.selectionStart).toBe("@claude:1 /model ".length);
    await expect(page.getByRole("option", { name: /claude-opus-4-6/i })).toBeVisible();
    expect((await postedBodies()).length).toBe(countBeforeModelClick);

    // Prefilling while draft already has prose appends on a new line instead of wiping existing text.
    await composer.fill("先看一眼");
    const railReopened1 = await openChannelDetails(page);
    await railReopened1.locator('[data-rail-agent="instance-claude-1"] [data-rail-agent-details-trigger="instance-claude-1"]').click();
    await railReopened1.locator('[data-rail-agent-popover="instance-claude-1"]').getByRole("button", { name: /Change model/i }).click();
    await expectDraft(composer, "先看一眼\n@claude:1 /model ");

    // Choosing a model from completion finishes the command without auto-sending, then Enter posts it.
    await composer.fill("");
    const railReopened2 = await openChannelDetails(page);
    await railReopened2.locator('[data-rail-agent="instance-claude-1"] [data-rail-agent-details-trigger="instance-claude-1"]').click();
    await railReopened2.locator('[data-rail-agent-popover="instance-claude-1"]').getByRole("button", { name: /Change model/i }).click();
    await page.getByRole("option", { name: /claude-opus-4-6/i }).click();
    await expectDraft(composer, /@claude:1 \/model claude-opus-4-6\s*$/);
    expect((await postedBodies()).length).toBe(countBeforeModelClick);
    await composer.press("ControlOrMeta+Enter");
    await expect.poll(async () => (await postedBodies()).at(-1)?.trim()).toBe("@claude:1 /model claude-opus-4-6");

    const modelRow = page.locator('[id="message:sent-3"]');
    await expect(modelRow).toBeVisible();

    // 4. Queued while busy -> command block shows "下一轮起用" AND right rail shows "Sonnet 4.6 → Opus 4.6".
    pushCommandResult("sent-3", "controls", {
      controls: [{
        kind: "model",
        target: "claude:1",
        status: "switched",
        selected: "claude-opus-4-6",
        nextTurn: true,
        summary: "下一轮起用 claude-opus-4-6",
      }],
    });
    pushInstance(makeBusyInstance({ pendingModel: "claude-opus-4-6" }));

    await expect(modelRow.getByTestId("control-switch-receipt")).toHaveText("下一轮起用 claude-opus-4-6");
    await expect(modelRow.getByTestId("control-switch-receipt")).toHaveAttribute("data-control-settlement", "queued");
    const railQueued = await openChannelDetails(page);
    const queuedRow1 = railQueued.locator('[data-rail-agent="instance-claude-1"]');
    await expect(queuedRow1.getByTestId("rail-agent-pending-model")).toHaveText("Sonnet 4.6 → Opus 4.6");

    // 5. Settlement frame arrives -> command block flips to "已切到" AND right rail clears pending transition!
    pushCommandResult("sent-3", "controls", {
      controls: [{
        kind: "model",
        target: "claude:1",
        status: "switched",
        selected: "claude-opus-4-6",
        settlement: "applied",
        summary: "已切到 claude-opus-4-6",
      }],
    });
    pushInstance(makeBusyInstance({
      model: "claude-opus-4-6",
      pendingModel: undefined,
      statusChips: [
        { id: "model", label: "Model", value: "Opus 4.6" },
        { id: "effort", label: "Effort", value: "medium" },
      ],
    }));

    await expect(modelRow.getByTestId("control-switch-receipt")).toHaveText("已切到 claude-opus-4-6");
    await expect(modelRow.getByTestId("control-switch-receipt")).toHaveAttribute("data-control-settlement", "applied");
    await expect(queuedRow1.getByTestId("rail-agent-pending-model")).toHaveCount(0);
  });
});

test.describe("mobile 390px interrupt and model switch entries", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("390px mobile runs sheet hides inline interrupt to avoid accidental taps and offers interrupt in expanded toolbar + model prefill", async ({ page }) => {
    const busy = makeBusyInstance({ pendingModel: "claude-opus-4-6" });
    const { postedBodies, assertInterruptReceipt } =
      await setupInterruptAndModelChannel(page, [busy], ["@claude:1:interrupt"]);

    // Duplicate mobile run status bar is removed; open channel details overlay from the header.
    await expect(page.getByTestId("mobile-run-status-bar")).toHaveCount(0);
    await openChannelDetails(page);
    const row1 = page.locator('[data-rail-agent="instance-claude-1"]');
    await expect(row1).toBeVisible();
    await expect(row1.getByTestId("rail-agent-pending-model")).toHaveText("Sonnet 4.6 → Opus 4.6");

    // Touch hides the 24px inline Interrupt icon next to `...` to prevent mis-taps; Interrupt lives in the expanded toolbar.
    await expect(row1.getByTestId("rail-agent-interrupt-button")).toBeHidden();
    await row1.locator('[data-rail-agent-details-trigger="instance-claude-1"]').click();
    const toolbarInterrupt = page.locator('[data-rail-agent-popover="instance-claude-1"] [data-action="interrupt"]');
    await expect(toolbarInterrupt).toBeVisible();
    await toolbarInterrupt.click();
    await assertInterruptReceipt(
      "@claude:1:interrupt",
      "sent-2",
      "已中断 @claude:1 的当前轮，实例仍在运行（空闲待命）。",
      "success",
    );

    // Re-open channel details overlay, tap model tag -> closes overlay, prefills bottom composer with `@claude:1 /model `, no new overlay form.
    const beforePrefillCount = (await postedBodies()).length;
    await openChannelDetails(page);
    await page.locator('[data-rail-agent="instance-claude-1"]').getByTestId("rail-agent-pending-model").click();

    await expect(page.locator('[role="listbox"][aria-label*="options"]')).toHaveCount(0);
    const mobileComposer = page.getByRole("textbox", { name: "Write in document" });
    await expectDraft(mobileComposer, "@claude:1 /model ");
    expect((await postedBodies()).length).toBe(beforePrefillCount);
  });
});
