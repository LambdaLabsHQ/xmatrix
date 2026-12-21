import { defaultMessagePosition, messagePositionBetween } from "@xmatrix/protocol";
import { expectDraft } from "./composer-draft";
import { expect, test, type Page } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule, releaseFixture } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  FIXTURE_AGENT_REGISTRATION,
  closeChannelDetails,
  conversationOpened,
  installWorkspaceStubs,
  openChannelDetails,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, viewport: { width: 1360, height: 860 }, deviceScaleFactor: 2 });

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 21, minute)).toISOString();

const agentSender = {
  kind: "agent" as const,
  identityId: "agent:antigravity",
  agentId: "agent:antigravity",
  agentName: "antigravity",
  label: "antigravity:6",
  instanceId: "instance-agy-6",
  channelInstanceId: "6",
  instanceLabel: "antigravity:6",
  userId: "e2e-user",
  email: "",
};

async function openPositionedDocument(page: Page) {
  await page.clock.install();
  const waitingSince = Date.now() - 2 * 60_000 - 10_000;
  const channel = {
    ...E2E_CHANNEL,
    name: "from-flow-to-crystal",
    messageCount: 5,
    lastMessageSequence: 5,
    updatedAt: at(6),
    memberPresence: {
      "agent:antigravity": {
        registration: { ...FIXTURE_AGENT_REGISTRATION, harness: "antigravity" },
        kind: "agent",
        status: "busy",
        label: "antigravity",
        instances: [
          {
            id: "instance-agy-6",
            channelInstanceId: "6",
            label: "antigravity:6",
            connectedAt: E2E_NOW,
            lastSeenAt: E2E_NOW,
            status: "busy",
            model: "gemini-4-carbon",
            effort: "high",
            gitBranch: "feat/web-repl-document-blocks",
            runtimeState: {
              status: "running",
              waiting: {
                kind: "background",
                label: "2 tasks",
                details: ["pnpm check:duplicates", "playwright test document-view.spec.ts"],
                sinceMillis: waitingSince,
              },
            },
          },
        ],
      },
    },
  };

  const underPromptPos = messagePositionBetween(defaultMessagePosition(1), defaultMessagePosition(2)).position;
  const history = [
    {
      messageId: "m-prompt-1",
      channelId: channel.id,
      sequence: 1,
      body: "把底部输入框和胶囊干掉，回答挂在原请求下面，原请求折成单行来历。",
      sentAt: at(1),
      from: E2E_USER_SENDER,
    },
    {
      messageId: "m-norn-2",
      channelId: channel.id,
      sequence: 2,
      body: "```norn\nafter(2026-12-01T22:31Z)->wait\nrun(@claude(~model=\"claude-fable-5-2\"), \"回到本频道一起协作并指导推进文档化改造\")->wait\n```",
      sentAt: at(2),
      from: E2E_USER_SENDER,
    },
    {
      messageId: "m-work-3",
      channelId: channel.id,
      sequence: 3,
      position: messagePositionBetween(defaultMessagePosition(1), underPromptPos).position,
      parentMessageId: "m-prompt-1",
      body: "Worked for 38s · 3 actions",
      sentAt: at(3),
      from: agentSender,
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt: at(2),
          endedAt: at(3),
          steps: [
            { tool: "Edit", detail: "channel-history.ts", at: at(2) },
            { tool: "Edit", detail: "document-block-controls.tsx", at: at(2) },
            { tool: "Bash", detail: "pnpm test", at: at(3) },
          ],
        },
      },
    },
    {
      messageId: "m-result-4",
      channelId: channel.id,
      sequence: 4,
      position: underPromptPos,
      parentMessageId: "m-prompt-1",
      replyToMessageId: "m-prompt-1",
      body: "### 从流到结晶：无输入框文档 REPL\n\n- **单一偏序**：所有块按 `position` 排定，30 分钟后挂回第 1 块下也不会被 `sentAt` 踹到底部。\n- **单件事原地坍缩**：短提问自动退成结论上方单行 `↳` 来历，点开回看原文。\n- **桌面末尾纯纸面草稿块**：去掉底部悬浮聊天胶囊，打开频道光标直接落在文档流末尾。",
      sentAt: at(4),
      from: agentSender,
    },
    {
      messageId: "m-goal-5",
      channelId: channel.id,
      sequence: 5,
      body: "@antigravity:6 /goal 完成 REPL Web 半边并上线 beta",
      sentAt: at(5),
      from: E2E_USER_SENDER,
    },
  ];

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [channel],
    registrations: [
      {
        key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "fixture-machine", harness: "claude" },
        machineName: "Fixture Machine",
        models: ["claude-fable-5-2"],
        modelCatalog: [{ model: "claude-fable-5-2", efforts: [{ value: "high" }] }],
      },
    ],
  });
  await fixtureJson(page, "doc-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages: history,
  });
  await fixtureJson(page, "doc-norn-program", "**/api/xmatrix/spaces/*/norn-programs/m-norn-2", { program: null });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await expect(page.locator(".app-message-timeline .app-message-row").first()).toBeVisible();
  await conversationOpened(page);

  return channel;
}

test("desktop REPL document view: tail paper draft, positioned under/after flow, Edit!=Eval, and /goal receipts + rerun", async ({ page }, testInfo) => {
  const channel = await openPositionedDocument(page);
  // 1. Desktop removes bottom floating input capsule AND hides the tail draft at rest until the person types or clicks.
  const tailSlot = page.locator(".app-message-timeline [data-testid='document-tail-slot']");
  const tailTrigger = page.locator(".app-message-timeline [data-testid='document-tail-trigger']");
  await expect(page.locator(".app-composer")).toHaveCount(0);
  await expect(tailSlot).toHaveCount(0);
  await expect(tailTrigger).toBeVisible();

  // Direct typing while document-focused opens the pure-paper WYSIWYG tail block (zero box, zero Send button) and keeps the first keystroke.
  // An unfinished mention stays in the editor even with immediate prose saves.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
  await page.keyboard.press("@");
  await expect(tailSlot).toBeVisible();
  const tailLiveEditor = tailSlot.locator('[data-live-block-editor="insert"]').first();
  await expect(tailLiveEditor).toBeFocused();
  await page.keyboard.insertText("draft");
  const tailChrome = await tailSlot.evaluate((el) => {
    const editor = el.querySelector<HTMLElement & { composerField?: { value: string } }>('[data-live-block-editor="insert"]');
    return {
      draft: editor?.composerField?.value ?? null,
      hasBox: el.querySelectorAll(".app-composer-box").length,
      hasSend: Array.from(el.querySelectorAll("button")).filter((b) => b.textContent?.trim() === "Send").length,
    };
  });
  expect(tailChrome).toEqual({ draft: "@draft", hasBox: 0, hasSend: 0 });

  // Clearing and pressing Escape immediately dismisses the empty tail draft; clicking the quiet tail trigger reopens it,
  // and blurring while empty dismisses it again.
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expectDraft(tailLiveEditor, "");
  await page.clock.resume();
  await page.keyboard.press("Escape");
  await expect(tailSlot).toHaveCount(0);
  await tailTrigger.click();
  await expect(tailSlot).toBeVisible();
  await expect(tailLiveEditor).toBeFocused();
  await page.locator('[id="message:m-goal-5"]').click();
  await expect(tailSlot).toHaveCount(0);

  // 2. Positioned `under:` result (`m-result-4`, seq 4) stands directly below `m-prompt-1` and ABOVE `m-norn-2` (seq 2);
  //    short human prompts stay directly visible rather than retiring into a `↳` provenance bar.
  const promptRow = page.locator('[id="message:m-prompt-1"]');
  const resultRow = page.locator('[id="message:m-result-4"]');
  const nornRow = page.locator('[id="message:m-norn-2"]');
  const goalRow = page.locator('[id="message:m-goal-5"]');
  await expect(promptRow).toBeVisible();
  await expect(resultRow).toBeVisible();
  await expect(nornRow).toBeVisible();
  await expect(promptRow).toContainText("把底部输入框和胶囊干掉");
  await expect(resultRow.getByTestId("document-provenance-bar")).toHaveCount(0);

  const [promptBox, resultBox, nornBox] = await Promise.all([
    promptRow.boundingBox(),
    resultRow.boundingBox(),
    nornRow.boundingBox(),
  ]);
  expect(promptBox!.y).toBeLessThan(resultBox!.y);
  expect(resultBox!.y).toBeLessThan(nornBox!.y);

  // On-demand Channel details drawer hosts single-line Agent row (<=56px) whose details popover carries Waiting + Locate / Handoff / Reborn / Stop.
  const rail = await openChannelDetails(page);
  const railRow = rail.locator('[data-rail-agent="instance-agy-6"]');
  await expect(railRow).toBeVisible();
  expect((await railRow.boundingBox())?.height ?? 999).toBeLessThanOrEqual(56);
  await expect(railRow).toContainText("2 tasks");
  await railRow.locator('[data-rail-agent-details-trigger="instance-agy-6"]').click();
  const railPopover = rail.locator('[data-rail-agent-popover="instance-agy-6"]');
  await expect(railPopover.locator('[data-waiting="background"]')).toContainText("2 tasks");
  await expect(railPopover.locator('[data-waiting="background"]')).toContainText("pnpm check:duplicates");
  const railToolbar = railPopover.getByRole("toolbar", { name: "Controls for antigravity:6" });
  await expect(railToolbar.getByRole("button", { name: "Locate antigravity:6" })).toBeVisible();
  await expect(railToolbar.getByRole("button", { name: "Hand off antigravity:6" })).toBeVisible();
  await expect(railToolbar.getByRole("button", { name: "Reborn antigravity:6" })).toBeVisible();
  await expect(railToolbar.getByRole("button", { name: "Stop antigravity:6" })).toBeVisible();
  await page.keyboard.press("Escape");
  await closeChannelDetails(page);

  // 3. `/goal` command block shows GoalCommandReceiptBar and supports `Modify and re-run command` (`after:<id>`).
  await expect(goalRow.getByTestId("goal-command-receipt")).toContainText("Goal set");
  await expect(goalRow.getByTestId("goal-command-receipt")).toContainText("@antigravity:6");

  // Short document: when opened on demand, tail draft sits directly under the last block (< 40px gap) with blank paper below.
  await tailTrigger.click();
  await expect(tailSlot).toBeVisible();
  const [goalBox, tailBox, timelineBox] = await Promise.all([
    goalRow.boundingBox(),
    tailSlot.boundingBox(),
    page.locator(".app-message-timeline").boundingBox(),
  ]);
  const gapAfterLastBlock = tailBox!.y - (goalBox!.y + goalBox!.height);
  expect(gapAfterLastBlock).toBeGreaterThanOrEqual(0);
  expect(gapAfterLastBlock).toBeLessThan(40);
  expect(timelineBox!.y + timelineBox!.height - (tailBox!.y + tailBox!.height)).toBeGreaterThan(120);

  await page.screenshot({ path: "/tmp/shot-repl-provenance-and-goal.png" });
  await page.screenshot({ path: testInfo.outputPath("repl-provenance-and-goal.png") });

  // 4. Right-click `Write here` opens pure-paper WYSIWYG inline block (`underMessageId` payload, zero box/Send button)
  //    and suppresses any tail editor so two editors never coexist on screen.
  const firstInline = {
    messageId: "m-sent-inline", channelId: channel.id, underMessageId: "m-result-4",
    from: E2E_USER_SENDER, sentAt: at(6), sequence: 6, entityVersion: 1, body: "精",
  };
  await fixtureRule(page, {
    id: "doc-inline-edit", pattern: `**/api/xmatrix/channels/${channel.id}/messages/m-sent-inline`,
    method: "PATCH", responder: { kind: "messageEdit", message: firstInline },
  });
  await fixtureJson(
    page,
    "doc-inline-send",
    new RegExp(`/api/xmatrix/channels/${channel.id}/messages$`, "u"),
    { message: firstInline },
    { method: "POST" },
  );
  await resultRow.locator(".rich-message").click({ button: "right", position: { x: 40, y: 12 } });
  const menuItems = page.getByTestId("block-context-menu").getByRole("menuitem");
  await expect(menuItems.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menuItems.nth(1)).toBeFocused();
  await page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Write here" }).click();
  const inlineSlot = resultRow.locator('[data-live-insert-slot="m-result-4"]');
  await expect(inlineSlot).toBeVisible();
  await expect(tailSlot).toHaveCount(0);
  await expect(inlineSlot.locator(".app-composer-box")).toHaveCount(0);

  const inlineEditor = inlineSlot.locator('[data-live-block-editor="insert"]').first();
  await expect(inlineEditor).toBeFocused();
  // The first confirmed character lands immediately. The launch waits for Enter.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
  await page.keyboard.type("@claude 精简第二节措辞");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("保持无阴影纯纸面");
  await expect.poll(() => fixtureRequestBodies(page, "doc-inline-send")).toEqual([
    expect.objectContaining({ body: "精", underMessageId: "m-result-4" }),
  ]);
  expect((await fixtureRequestBodies(page, "doc-inline-send"))[0]).not.toHaveProperty("replyToMessageId");
  expect((await fixtureRequestBodies(page, "doc-inline-edit")).some(edit => String(edit.body).includes("@claude"))).toBe(false);

  await page.keyboard.press("ControlOrMeta+Enter");
  await page.clock.resume();
  await expect.poll(async () => (await fixtureRequestBodies(page, "doc-inline-edit")).at(-1)?.body)
    .toBe("@claude 精简第二节措辞\\\n保持无阴影纯纸面");
  expect(await fixtureRequestBodies(page, "doc-inline-send")).toHaveLength(1);
  await expect(inlineSlot).toHaveCount(0);

  await page.screenshot({ path: "/tmp/shot-repl-explicit-eval.png" });
  await page.screenshot({ path: testInfo.outputPath("repl-explicit-eval.png") });

  // 5. Fork-and-Eval re-run on `/goal` command block pre-fills `After block` borderless editor and posts `afterMessageId`.
  await goalRow.locator(".rich-message").click({ button: "right", position: { x: 40, y: 12 } });
  await page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Modify and re-run" }).click();
  const rerunSlot = goalRow.locator('[data-live-insert-slot="m-goal-5"]');
  await expect(rerunSlot).toHaveAttribute("data-document-placement", "after");
  const rerunEditor = rerunSlot.locator('[data-live-block-editor="insert"]').first();
  await expectDraft(rerunEditor, "@antigravity:6 /goal 完成 REPL Web 半边并上线 beta");
  await page.keyboard.press("ControlOrMeta+a");
  await fixtureJson(page, "goal-send", `**/api/xmatrix/channels/${channel.id}/messages`,
    { message: { messageId: "m-goal-retry" } }, { method: "POST" });
  await page.keyboard.insertText("@antigravity:6 /goal replace 完成 REPL Web 半边并实测截图");
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect.poll(async () => (await fixtureRequestBodies(page, "goal-send")).at(-1)).toMatchObject({
    body: "@antigravity:6 /goal replace 完成 REPL Web 半边并实测截图",
    afterMessageId: "m-goal-5",
  });
  await expect(goalRow.getByTestId("goal-command-receipt")).toContainText("Goal set");

  // 6. Opening the on-demand Channel details popover and clicking Handoff reconciles declaratively without legacy :handoff:@ text.
  await fixtureJson(
    page,
    "doc-handoff-reconcile",
    new RegExp(`/api/xmatrix/channels/${channel.id}/collaborators/reconcile$`, "u"),
    { ok: true, applied: [{ status: "applied" }] },
    { method: "POST" },
  );
  const reopenedRail = await openChannelDetails(page);
  await reopenedRail.locator('[data-rail-agent="instance-agy-6"] [data-rail-agent-details-trigger="instance-agy-6"]').click();
  await reopenedRail.getByRole("toolbar", { name: "Controls for antigravity:6" }).getByRole("button", { name: "Hand off antigravity:6" }).click();
  const handoffPicker = reopenedRail.getByTestId("handoff-target-picker");
  await expect(handoffPicker).toBeVisible();
  await handoffPicker.getByRole("option", { name: /^Auto\b/ }).click();
  await expect.poll(() => fixtureRequestBodies(page, "doc-handoff-reconcile")).toEqual([
    expect.objectContaining({
      action: expect.objectContaining({ kind: "handoff", instanceId: "instance-agy-6" }),
    }),
  ]);
  await expect(tailSlot).toHaveCount(0);
});
test("Write here keeps the pending mention focused when autosave binds the row before confirmation", async ({ page }) => {
  const channel = await openPositionedDocument(page);
  const saved = {
    messageId: "saved-inline", channelId: channel.id, underMessageId: "m-result-4",
    from: E2E_USER_SENDER, sentAt: at(6), sequence: 6, entityVersion: 1,
    body: "Check the report", reactions: [], annotations: [], attachments: [],
  };
  const confirmed = { ...saved, entityVersion: 2, body: `@claude ${saved.body}` };
  const path = `**/api/xmatrix/channels/${channel.id}/messages`;
  await fixtureJson(page, "inline-autosave", path, { message: saved }, { method: "POST" });
  await fixtureJson(page, "inline-confirm", `${path}/${saved.messageId}`, { message: confirmed }, { method: "PATCH" });
  const row = page.locator('[id="message:m-result-4"]');
  await row.locator(".rich-message").click({ button: "right", position: { x: 40, y: 12 } });
  await page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Write here" }).click();
  const editor = row.getByRole("textbox", { name: "Write under block" });
  await expect(editor).toBeFocused();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
  await page.keyboard.insertText(confirmed.body);
  await expect.poll(() => fixtureRequestBodies(page, "inline-autosave")).toEqual([
    expect.objectContaining({ body: saved.body, underMessageId: saved.underMessageId }),
  ]);
  await page.clock.resume();
  await expect(editor).toHaveAttribute("data-live-block-editor", "edit");
  await expect(editor).toBeFocused();
  await expect(editor.locator('[data-command-state="editing"]')).toHaveText("@claude");
  expect(await fixtureRequestBodies(page, "inline-confirm")).toHaveLength(0);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect.poll(() => fixtureRequestBodies(page, "inline-confirm")).toEqual([
    expect.objectContaining({ baseBody: saved.body, body: confirmed.body }),
  ]);
  expect(await fixtureRequestBodies(page, "inline-autosave")).toHaveLength(1);
});


function buildNumberedDocumentFixture(
  count: number,
  bodyOf: (seq: number) => string,
  channelOverrides: Partial<typeof E2E_CHANNEL> = {},
) {
  const channel = {
    ...E2E_CHANNEL,
    ...channelOverrides,
    messageCount: count,
    lastMessageSequence: count,
    updatedAt: at(55),
  };
  const messages = Array.from({ length: count }, (_unused, index) => {
    const seq = index + 1;
    return {
      messageId: `m-${seq}`,
      channelId: channel.id,
      sequence: seq,
      body: bodyOf(seq),
      sentAt: new Date(Date.UTC(2026, 11, 1, 20, seq % 60, Math.floor(seq / 60))).toISOString(),
      from: seq % 2 === 0 ? agentSender : E2E_USER_SENDER,
    };
  });
  return { channel, messages };
}

test("writing under block #40 keeps the viewport at block #40 and places the new block directly below it (P0-4)", async ({ page }) => {
  const { channel, messages } = buildNumberedDocumentFixture(
    80,
    (seq) => `Section block #${seq}: architectural note for item ${seq} with enough prose height to scroll naturally.`,
  );

  const insertedUnder40 = {
    messageId: "m-under-40",
    channelId: channel.id,
    sequence: 81,
    position: messagePositionBetween(defaultMessagePosition(40), defaultMessagePosition(41)).position,
    parentMessageId: "m-40",
    body: "Follow-up instruction anchored directly under block #40.",
    sentAt: new Date(Date.UTC(2026, 11, 1, 22, 30, 0)).toISOString(),
    from: E2E_USER_SENDER,
  };

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "long-doc-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages,
  });
  await fixtureJson(
    page,
    "send-under-40",
    new RegExp(`/api/xmatrix/channels/${channel.id}/messages$`, "u"),
    { message: insertedUnder40 },
    { method: "POST" },
  );
  await fixtureRule(page, {
    id: "ignore-read",
    pattern: `**/api/xmatrix/channels/${channel.id}/read`,
    method: "POST",
    responder: { kind: "json", status: 200, body: { ok: true } },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await conversationOpened(page);

  const row40 = page.locator('[id="message:m-40"]');
  const row41 = page.locator('[id="message:m-41"]');
  await page.locator(".app-message-timeline").hover();
  for (let step = 0; step < 16; step += 1) {
    const inView = (await row40.count()) > 0 && await row40.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 80 && r.bottom <= window.innerHeight - 120;
    }).catch(() => false);
    if (inView) break;
    await page.mouse.wheel(0, -420);
    await page.waitForTimeout(60);
  }
  await expect(row40).toBeVisible();
  await expect(row40).toBeInViewport();

  const beforeScroll = await page.locator(".app-message-timeline").evaluate((el) => ({
    scrollTop: el.scrollTop,
    maxScrollTop: el.scrollHeight - el.clientHeight,
  }));
  expect(beforeScroll.scrollTop).toBeLessThan(beforeScroll.maxScrollTop - 250);

  await row40.locator(".rich-message").click({ button: "right", position: { x: 40, y: 12 } });
  await page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Write here" }).click();
  const inlineSlot = row40.locator('[data-live-insert-slot="m-40"]');
  await expect(inlineSlot.locator('[data-live-block-editor="insert"]').first()).toBeFocused();
  await page.keyboard.insertText(insertedUnder40.body);
  await page.keyboard.press("ControlOrMeta+Enter");

  const insertedRow = page.locator('[id="message:m-under-40"]');
  await expect(insertedRow).toBeVisible();
  await expect(row40).toBeInViewport();

  const afterScroll = await page.locator(".app-message-timeline").evaluate((el) => ({
    scrollTop: el.scrollTop,
    maxScrollTop: el.scrollHeight - el.clientHeight,
  }));
  // Viewport stays anchored around block #40 and is NOT yanked to the bottom of the 60-block document.
  expect(afterScroll.scrollTop).toBeLessThan(afterScroll.maxScrollTop - 250);

  const [box40, boxInserted, box41] = await Promise.all([
    row40.boundingBox(),
    insertedRow.boundingBox(),
    row41.boundingBox(),
  ]);
  expect(boxInserted!.y).toBeGreaterThan(box40!.y);
  expect(boxInserted!.y).toBeLessThan(box41!.y);

  // Scrolling up to block #20 surfaces Jump to end; Jump to end and End return to the tail without forcing an empty draft open,
  // and when an unsent tail draft IS open they return to and focus it.
  const tailSlot = page.locator(".app-message-timeline [data-testid='document-tail-slot']");
  const tailEditor = tailSlot.locator('[data-live-block-editor="insert"]').first();
  const row20 = page.locator('[id="message:m-20"]');
  const row80 = page.locator('[id="message:m-80"]');
  const scrollToRow20 = async () => {
    await page.locator(".app-message-timeline").hover();
    for (let step = 0; step < 30; step += 1) {
      const inView = (await row20.count()) > 0 && await row20.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 80 && r.bottom <= window.innerHeight - 120;
      }).catch(() => false);
      if (inView) break;
      await page.mouse.wheel(0, -480);
      await page.waitForTimeout(50);
    }
    await expect(row20).toBeInViewport();
  };

  await expect(tailSlot).toHaveCount(0);
  await scrollToRow20();
  const jumpToTail = page.getByTestId("timeline-jump-to-tail");
  await expect(jumpToTail).toBeVisible();

  await jumpToTail.click();
  await expect(row80).toBeInViewport();
  await expect(tailSlot).toHaveCount(0);

  await scrollToRow20();
  await page.locator(".app-panel-header").first().click();
  await page.keyboard.press("End");
  await expect(row80).toBeInViewport();
  await expect(tailSlot).toHaveCount(0);

  // When a tail block is written, it auto-commits in real time and Jump to end / End scroll straight to the bottom.
  await fixtureJson(
    page,
    "send-tail-draft",
    new RegExp(`/api/xmatrix/channels/${channel.id}/messages$`, "u"),
    {
      message: {
        messageId: "m-tail-81",
        channelId: channel.id,
        sequence: 82,
        body: "keep tail draft",
        sentAt: new Date(Date.UTC(2026, 11, 1, 22, 31, 0)).toISOString(),
        from: E2E_USER_SENDER,
      },
    },
    { method: "POST" },
  );
  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  await expect(tailSlot).toBeVisible();
  await tailEditor.fill("keep tail draft");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.locator('[id="message:m-tail-81"]')).toBeVisible({ timeout: 5_000 });
  await page.locator(".app-message-timeline").evaluate((el) => { el.scrollTop = 1200; });
  await expect(jumpToTail).toBeVisible();
  await jumpToTail.click();
  await expect(page.locator('[id="message:m-tail-81"]')).toBeInViewport();

  await page.locator(".app-message-timeline").evaluate((el) => { el.scrollTop = 1200; });
  await page.locator(".app-panel-header").first().click();
  await page.keyboard.press("End");
  await expect(page.locator('[id="message:m-tail-81"]')).toBeInViewport();
});

test("3-block short document stays clean at rest, opens on demand hugging the last block (< 40px), and live arrivals keep it focused", async ({ page }) => {
  const space = workingAgentsSpace(1, "tail-flow");
  const send = await openWorkingAgentsSpace(
    page,
    space,
    channelHistory(3, "short-doc", (row) => `Short document block ${row}`),
    "Short document block 3",
    {
      fixtures: async () => {
        const committedTail = {
          messageId: "short-doc-tail-19",
          channelId: E2E_CHANNEL.id,
          sequence: 19,
          body: "tail draft stays focused",
          sentAt: new Date(Date.parse(E2E_NOW) + 19_000).toISOString(),
          from: { kind: "user", label: "Alex Chen", userId: "e2e-user", email: "alex@example.com" },
          reactions: [],
          annotations: [],
          attachments: [],
        };
        await fixtureJson(page, "send-short-doc-tail", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`, {
          message: committedTail,
        }, { method: "POST" });
        await fixtureJson(page, "patch-short-doc-tail", `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/short-doc-tail-19`, {
          message: { ...committedTail, body: "tail draft stays focused!" },
        }, { method: "PATCH" });
      },
    },
  );

  const tailSlot = page.locator(".app-message-timeline [data-testid='document-tail-slot']");
  const tailEditor = tailSlot.locator('[data-live-block-editor="insert"]').first();
  const row3 = page.locator('[id="message:short-doc-3"]');
  await expect(row3).toBeVisible();
  await expect(tailSlot).toHaveCount(0);

  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  await expect(tailSlot).toBeInViewport();
  await expect(tailEditor).toBeFocused();

  const [row3Box, tailBox, timelineBox] = await Promise.all([
    row3.boundingBox(),
    tailSlot.boundingBox(),
    page.locator(".app-message-timeline").boundingBox(),
  ]);
  const distanceFromLastBlock = tailBox!.y - (row3Box!.y + row3Box!.height);
  expect(distanceFromLastBlock).toBeGreaterThanOrEqual(0);
  expect(distanceFromLastBlock).toBeLessThan(40);
  expect(timelineBox!.y + timelineBox!.height - (tailBox!.y + tailBox!.height)).toBeGreaterThan(200);
  await expect(page.getByTestId("timeline-jump-to-tail")).toHaveCount(0);

  await page.keyboard.type("tail draft stays focused");
  const agent = space.agents[0]!;
  for (let seq = 4; seq <= 18; seq += 1) {
    send({
      type: "channel_message_received",
      message: {
        messageId: `short-doc-${seq}`,
        channelId: E2E_CHANNEL.id,
        sequence: seq,
        body: `Live block ${seq}: incoming analysis section appended above the tail draft while the reader rests at the end.`,
        sentAt: new Date(Date.parse(E2E_NOW) + seq * 1_000).toISOString(),
        reactions: [],
        annotations: [],
        attachments: [],
        from: {
          kind: "agent",
          label: agent.name,
          userId: "e2e-user",
          email: agent.email,
          identityId: agent.id,
          instanceId: agent.instances[0]!.id,
          channelInstanceId: "1",
          instanceLabel: agent.instances[0]!.label,
        },
      },
    });
  }

  await expect(page.locator('[id="message:short-doc-18"]')).toBeVisible();
  const activeEditor = page.locator(".app-message-timeline [data-live-block-editor]:focus");
  await expect(activeEditor).toBeInViewport();
  await expect(activeEditor).toBeFocused();
  await page.keyboard.type("!");
  await expectDraft(activeEditor, "tail draft stays focused!");
});

test("desktop keeps the in-flow tail draft and Jump to end when a pending approval card is docked", async ({ page }) => {
  const { channel, messages } = buildNumberedDocumentFixture(
    60,
    (seq) => `Block #${seq}: review note with pending cross-space read approval docked outside the scrollport.`,
    { name: "approvals-and-tail-doc" },
  );
  const grant = {
    id: "grant-doc-tail-1",
    spaceId: E2E_SPACE.id,
    ownerUserId: "e2e-user",
    channelId: channel.id,
    scope: "space",
    status: "pending",
    reason: "Read release notes from sibling Space",
    agentName: "claude",
    expiresAt: "2026-12-03T00:00:00.000Z",
    readCount: 0,
  };

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "approvals-doc-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages,
  });
  await fixtureJson(page, "approvals-doc-pending", `**/api/xmatrix/channels/${channel.id}/cross-space-read-grants/pending**`, {
    grants: [grant],
  });
  await fixtureJson(page, "approvals-doc-grant", `**/api/xmatrix/spaces/${E2E_SPACE.id}/cross-space-read-grants/${grant.id}`, {
    grant,
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await conversationOpened(page);

  const dock = page.locator(".app-channel-bottom-dock");
  const tailSlot = page.locator(".app-message-timeline [data-testid='document-tail-slot']");
  const tailEditor = tailSlot.locator('[data-live-block-editor="insert"]').first();

  await expect(dock).toBeVisible();
  await expect(page.getByRole("region", { name: "Pending approvals" })).toBeVisible();
  // Desktop never falls back to a floating `.app-composer` outside `.app-message-timeline`.
  await expect(page.locator(".app-message-surface > .app-composer")).toHaveCount(0);
  await expect(tailSlot).toHaveCount(0);
  await page.locator(".app-message-timeline [data-testid='document-tail-trigger']").click();
  await expect(tailSlot).toBeVisible();
  await expect(tailSlot).toBeInViewport();

  // Both the tail draft and the last block stay clear above the docked approval card.
  await expect.poll(async () => {
    const [tailBox, dockBox] = await Promise.all([tailSlot.boundingBox(), dock.boundingBox()]);
    return tailBox && dockBox ? dockBox.y - (tailBox.y + tailBox.height) : Number.NEGATIVE_INFINITY;
  }).toBeGreaterThanOrEqual(-1);

  // Scrolling up to block #20 scrolls the tail draft out of view and surfaces `Jump to end` above the dock.
  const row20 = page.locator('[id="message:m-20"]');
  await page.locator(".app-message-timeline").hover();
  for (let step = 0; step < 30; step += 1) {
    const inView = (await row20.count()) > 0 && await row20.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 80 && r.bottom <= window.innerHeight - 260;
    }).catch(() => false);
    if (inView) break;
    await page.mouse.wheel(0, -480);
    await page.waitForTimeout(50);
  }
  await expect(row20).toBeInViewport();
  await expect(tailSlot).not.toBeInViewport();

  const jumpToTail = page.getByTestId("timeline-jump-to-tail");
  await expect(jumpToTail).toBeVisible();
  const [jumpBox, dockBox] = await Promise.all([jumpToTail.boundingBox(), dock.boundingBox()]);
  expect(jumpBox!.y + jumpBox!.height).toBeLessThanOrEqual(dockBox!.y + 1);

  await jumpToTail.click();
  await expect(tailSlot).toBeInViewport();
  await expect(tailEditor).toBeFocused();
});

test("desktop right details rail stays permanently docked on xl+, hides automatically when narrow, and omits any header drawer toggle or duplicate Share icon", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { channel, messages } = buildNumberedDocumentFixture(3, (seq) => `Drawer persistence check block ${seq}`);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...channel, summary: "Persistent right drawer summary for regression check." }],
  });
  await fixtureJson(page, "drawer-persist-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages,
    hasMore: false,
  });

  // Even if an older session stored the legacy desktop-channel-details-open=0 flag,
  // wide desktop keeps the right details rail docked without stranding users.
  await page.addInitScript(() => {
    window.localStorage.setItem("xmatrix:desktop-channel-details-open", "0");
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await conversationOpened(page);

  const header = page.locator(".app-panel-header").first();
  const dockedDrawer = page.locator('[data-details-drawer="docked"]');
  await expect(header.getByRole("button", { name: "Channel details" })).toHaveCount(0);
  await expect(header.getByRole("button", { name: "Copy channel link" })).toHaveCount(0);
  await expect(header.getByRole("button", { name: "Share", exact: true })).toHaveCount(1);
  await expect(dockedDrawer).toBeVisible();
  await expect(dockedDrawer).toContainText("Persistent right drawer summary for regression check.");
  await expect(dockedDrawer.getByRole("heading", { name: "Subscriptions" })).toHaveCount(0);
  await page.reload();
  await expect(dockedDrawer).toContainText("Persistent right drawer summary for regression check.");
  await expect(dockedDrawer.getByRole("heading", { name: "Subscriptions" })).toHaveCount(0);

  // Below xl (1024px), the docked rail hides automatically with no header drawer button.
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(dockedDrawer).not.toBeVisible();
  await expect(header.getByRole("button", { name: "Channel details" })).toHaveCount(0);

  // Widening back to xl+ restores the docked right rail automatically.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(dockedDrawer).toBeVisible();
});

test("desktop on-demand tail draft does not mount prematurely while channel history skeleton is loading", async ({ page }) => {
  const { channel, messages } = buildNumberedDocumentFixture(
    2,
    (seq) => `Existing block #${seq} before live walkthrough.`,
    { name: "loading-tail-guard" },
  );

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureRule(page, {
    id: "held-loading-tail-history",
    pattern: `**/api/xmatrix/channels/${channel.id}/history**`,
    responder: { kind: "deferred", json: { hasMore: false, messages } },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const skeleton = page.locator(".app-message-timeline-skeleton");
  const tailSlot = page.locator(".app-message-timeline [data-testid='document-tail-slot']");
  const tailTrigger = page.locator(".app-message-timeline [data-testid='document-tail-trigger']");

  await expect(skeleton).toBeVisible();
  await expect(tailSlot).toHaveCount(0);

  await releaseFixture(page, "held-loading-tail-history");
  await expect(skeleton).toBeHidden();
  await expect(page.locator('[id="message:m-2"]')).toBeVisible();
  await expect(tailSlot).toHaveCount(0);
  await expect(tailTrigger).toBeVisible();
});

test("desktop empty channel keeps tail draft closed during skeleton and opens it once empty history resolves", async ({ page }) => {
  const channel = {
    ...E2E_CHANNEL,
    name: "empty-tail-guard",
    messageCount: 0,
    lastMessageSequence: 0,
  };

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureRule(page, {
    id: "held-empty-tail-history",
    pattern: `**/api/xmatrix/channels/${channel.id}/history**`,
    responder: { kind: "deferred", json: { hasMore: false, messages: [] } },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  const skeleton = page.locator(".app-message-timeline-skeleton");
  const tailSlot = page.locator(".app-message-timeline [data-testid='document-tail-slot']");

  await expect(skeleton).toBeVisible();
  await expect(tailSlot).toHaveCount(0);

  await releaseFixture(page, "held-empty-tail-history");
  await expect(skeleton).toBeHidden();
  await expect(tailSlot).toBeVisible();
});
