import { expectDraft } from "./composer-draft";
import { channelHistoryFixture, E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_SPACE, E2E_USER_SENDER, fixtureConversationCreate, installWorkspaceStubs, routeHumanSocket, startMobileNewConversation, startNewConversation } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { CREATED_CHANNEL_ID, fixtureChannelCreate, fixtureCreatedChannelIds, fixtureJson, fixtureRequestBodies, fixtureRequests, releaseFixture } from "./in-page-api-fixtures";

async function setupSeamlessNewConversation(
  page: import("@playwright/test").Page,
  opts: {
    readonly messageId: string;
    readonly firstBody: string;
    readonly editedBody: string;
    readonly delayMs: number;
    readonly channelName?: string;
  },
) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureConversationCreate(page, { ...E2E_CHANNEL, name: opts.channelName ?? opts.firstBody });
  const firstMessage = {
    messageId: opts.messageId,
    channelId: "echoed",
    sequence: 1,
    entityVersion: 1,
    from: E2E_USER_SENDER,
    body: opts.firstBody,
    sentAt: "2026-07-01T00:00:00.000Z",
  };
  await fixtureJson(
    page,
    "conversation-first-message",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: firstMessage },
    { method: "POST", delayMs: opts.delayMs, echoChannelId: true },
  );
  await fixtureJson(
    page,
    "conversation-created-history",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/history`, "u"),
    { messages: [firstMessage], hasMore: false },
    { echoChannelId: true },
  );
  await fixtureJson(
    page,
    "conversation-first-message-edit",
    new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages/${opts.messageId}$`, "u"),
    {
      message: {
        ...firstMessage,
        entityVersion: 2,
        body: opts.editedBody,
        editedAt: "2026-07-01T00:00:05.000Z",
      },
    },
    { method: "PATCH", echoChannelId: true },
  );
}

async function fixtureStandby(page: import("@playwright/test").Page, standbyState: "warming" | "ready") {
  const collaborator = { ownerUserId: "owner", machineId: "mac", machineName: "Laptop", harness: "claude",
    agentName: "claude", standbyState, warmCapable: true };
  await fixtureJson(page, "standby", "**/api/xmatrix/spaces/space-personal/standby-collaborator",
    { collaborator, candidates: [collaborator, { ...collaborator, machineId: "other" }] });
}

// A new conversation is an empty conversation with the usual composer: + or Ctrl+N, type, send.
test.describe("on a desktop", () => {
test.use(E2E_DESKTOP_CONTEXT);
test("a new conversation completes the Space's repos after a summon", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL],
    registrations: [{ key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness: "codex" },
      displayName: "codex", machineName: "My Mac", models: [] }],
    launchTargets: { repos: [{ value: "owner/xmatrix" }], workspaces: [] } });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await page.locator(".app-sidebar .app-list-create").click();
  const input = page.getByTestId("new-conversation").getByLabel("What should happen");
  await input.pressSequentially("@codex rep");
  await expect(page.locator(".app-mention-suggestions").getByRole("option")
    .filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await input.press("Tab");
  await expectDraft(input, "@codex repo:owner/xmatrix ");
});

test("a new conversation opens as borderless WYSIWYG paper identical to the created document", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const created = { ...E2E_CHANNEL, name: "hello" };
  await fixtureConversationCreate(page, created);
  await fixtureJson(page, "conversation-first-message", new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: { messageId: "m-hello" } }, { method: "POST", delayMs: 2_000 });
  const composer = await startNewConversation(page);
  await expect(composer.locator(".app-composer")).toHaveCount(0);
  await expect(composer.getByRole("button", { name: "Start conversation" })).toHaveCount(0);
  await expect(composer.getByTestId("new-conversation-starters")).toHaveCount(0);
  await expect(composer.getByTestId("live-block-attach-button")).toBeHidden();
  await expect(composer.locator(".app-panel-header")).toBeVisible();
  const editor = composer.getByLabel("What should happen");
  await expect(editor).toBeFocused();
  await expect(composer.getByTestId("composer-hint")).toBeVisible();
  await expect(composer.getByTestId("composer-hint")).toContainText(/@ to summon an agent|\[\[ for pages|# for channels/);
  const newEditorBox = (await editor.boundingBox())!;
  await page.keyboard.type("hello");
  await expect(composer.getByTestId("composer-hint")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(composer).toBeHidden();
  const createdProse = page.locator(".app-message-timeline .rich-message").filter({ hasText: "hello" }).first();
  await expect(createdProse).toBeVisible();
  const createdProseBox = (await createdProse.boundingBox())!;
  // New conversation aligns horizontally and vertically with the created channel column.
  expect(Math.abs(newEditorBox.x - createdProseBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(newEditorBox.width - createdProseBox.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(newEditorBox.y - createdProseBox.y)).toBeLessThanOrEqual(4);
});

test("a new flow allows an optional custom title, desktop media attach, and renders calm draft details", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureConversationCreate(page, { ...E2E_CHANNEL, name: "Launch checklist" });
  await fixtureJson(page, "conversation-first-message", new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: { messageId: "m-custom-title" } }, { method: "POST" });

  const composer = await startNewConversation(page);
  await expect(page.getByTestId("draft-channel-attach")).toBeVisible();
  const draftDetails = page.getByTestId("draft-flow-details");
  await expect(draftDetails).toBeVisible();
  await expect(draftDetails).toContainText("Collaborators");
  await expect(draftDetails).not.toContainText("Summary");
  await expect(draftDetails).not.toContainText("Durable decisions automatically crystallize into Memory.");

  // Click header title to assign an explicit custom name before sending the first message.
  await composer.getByTestId("draft-flow-title").click();
  const titleInput = composer.getByRole("textbox", { name: "Flow title" });
  await expect(titleInput).toBeFocused();
  await titleInput.fill("Launch checklist");
  await titleInput.press("Enter");
  await expect(composer.getByTestId("draft-flow-title")).toHaveText("Launch checklist");

  const editor = composer.getByLabel("What should happen");
  await editor.click();
  await page.keyboard.type("Verify beta release notes");
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect.poll(async () => (await fixtureRequestBodies(page, "conversation-create")).length).toBe(1);
  const [createdPayload] = await fixtureRequestBodies(page, "conversation-create");
  expect(createdPayload).toMatchObject({ name: "Launch checklist" });
});

test("a visible Space prepares a slot before Ctrl+N and a slow hint never blocks the draft", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL],
    registrations: [{ key: { spaceId: E2E_SPACE.id, ownerUserId: "owner", machineId: "mac", harness: "claude" },
      live: { machine: { online: true }, running: [] } }] });
  await fixtureConversationCreate(page, E2E_CHANNEL);
  await fixtureStandby(page, "ready");
  await fixtureJson(page, "prepare-slot", "**/api/xmatrix/spaces/space-personal/standby-collaborator/prepare",
    {}, { method: "POST", delayMs: 12_000 });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect.poll(() => fixtureRequests(page, "prepare-slot")).toHaveLength(1);
  await expect(page.getByTestId("new-conversation")).toBeHidden();
  expect(await fixtureRequests(page, "standby")).toEqual([]);
  expect(await fixtureRequests(page, "conversation-create")).toEqual([]);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.keyboard.press("Control+n");
  await expect(page.getByTestId("new-conversation").getByLabel("What should happen")).toBeFocused();
  await expect(page.getByTestId("draft-standby-collaborator").locator('[data-standby-state="ready"]')).toBeVisible();
  expect(await fixtureRequests(page, "prepare-slot")).toHaveLength(1);
  expect(await fixtureRequests(page, "conversation-create")).toEqual([]);
});

test("the standby collaborator stays visible from the first character through launch and presence", async ({ page }) => {
  const socket = await routeHumanSocket(page);
  await setupSeamlessNewConversation(page, {
    messageId: "opening", firstBody: "帮", editedBody: "帮我检查", delayMs: 120,
  });
  await fixtureStandby(page, "warming");
  const composer = await startNewConversation(page);
  const rail = page.locator('[data-details-drawer="docked"]');
  await expect(rail.getByText("@claude", { exact: true })).toBeVisible();
  const editor = await composer.getByLabel("What should happen").elementHandle();
  const frames = await page.evaluateHandle(() => {
    const gaps: string[] = [];
    const record = () => {
      const rail = document.querySelector<HTMLElement>('[data-details-drawer="docked"]');
      const text = rail?.innerText ?? "";
      if ((text.match(/@claude/g)?.length !== 1 || /\boffline\b/i.test(text)) && gaps.length < 3) gaps.push(text);
      raf = requestAnimationFrame(record);
    };
    let raf = requestAnimationFrame(record);
    return () => { cancelAnimationFrame(raf); return gaps; };
  });
  await page.keyboard.type("帮");
  const liveEdit = page.locator('[data-live-block-editor="edit"][data-live-block-id="opening"]');
  await expect(liveEdit).toBeFocused();
  await expect(rail).toContainText("@claude", { timeout: 1500 });
  await expect(rail.getByText("Switch")).toHaveCount(0);
  await page.keyboard.type("我检查");
  await expect(liveEdit).toContainText("帮我检查");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message-edit")).not.toEqual([]);

  const [channelId] = await fixtureCreatedChannelIds(page, "conversation-create");
  const now = new Date().toISOString();
  const instance = { id: `${channelId}:1`, channelId, channelInstanceId: "1", label: "claude:1",
    agentName: "claude", registration: { ownerUserId: "owner", machineId: "mac", harness: "claude" },
    revision: { version: 2, sequence: 1 },
    connectedAt: now, lastSeenAt: now, status: "busy" };
  await fixtureJson(page, "opening-launch", `**/api/xmatrix/channels/${channelId}/agent-launches/query`, {
    launches: [{ launchId: "launch", sourceMessageId: "opening", channelId, instanceId: instance.id, runId: "run",
      state: "spawned", targetName: "claude", createdAt: now, updatedAt: now, attempt: 0, retryable: false }],
  });
  socket.send({ type: "observable_event", event: { id: "launch", type: "channel_invocations_changed",
    channelId, workspaceUserId: "system:xmatrix", timestamp: now, metadata: {} } });
  await expect(rail.getByRole("button", { name: "Open @claude summon details" })).toBeVisible();
  // The Hub allocates an Instance before its first socket connects.
  const starting = { ...instance, revision: { version: 1, sequence: 0 }, status: "offline", rest: "waking" };
  socket.send({ type: "instance_records", records: [starting] });
  const row = rail.locator(`[data-rail-agent="${instance.id}"]`);
  const avatar = row.locator(".identity-avatar");
  await expect(avatar).toHaveAttribute("data-rest", "waking");
  await expect(row.getByText("Starting", { exact: true })).toBeVisible({ timeout: 2000 });
  await expect(row.locator('[title*="offline" i], [aria-label*="offline" i]')).toHaveCount(0);
  await expect(avatar.locator(".identity-avatar-face")).toHaveCSS("opacity", "1");
  await expect(rail.getByRole("button", { name: "Open @claude summon details" })).toHaveCount(0);
  socket.send({ type: "instance_records", records: [{ ...instance, status: "online" }] });
  await expect(avatar).toHaveAttribute("aria-label", /online/);
  await expect(row.getByText("online", { exact: true })).toBeVisible();
  expect(await frames.evaluate((finish) => finish())).toEqual([]);
  // An actual loss of the machine must still be visible.
  socket.send({ type: "instance_records", records: [{ ...instance, revision: { version: 2, sequence: 2 },
    status: "offline", offlineReason: "machine_offline" }] });
  await expect(row.getByText("Machine offline", { exact: true })).toBeVisible();
  expect(await liveEdit.evaluate((node, original) => node === original, editor)).toBe(true);
  await expect(liveEdit).toBeFocused();
});

test("pause auto-commit on a new conversation preserves focus, editing state, and keystrokes without re-clicking", async ({ page }) => {
  await setupSeamlessNewConversation(page, {
    messageId: "m-seam",
    firstBody: "first part",
    editedBody: "first part while saving and after",
    delayMs: 400,
  });

  const composer = await startNewConversation(page);
  const draftEditor = composer.getByLabel("What should happen");
  await expect(draftEditor).toBeFocused();
  const originalEditor = await draftEditor.elementHandle();
  const draftBox = (await draftEditor.boundingBox())!;

  await page.keyboard.insertText("first part");
  // Wait for the first save while keeping focus in the draft editor.
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"), { timeout: 5_000 })
    .toEqual([expect.objectContaining({ body: "first part" })]);

  // Keep typing immediately while POST /messages is still in flight — never click.
  await page.keyboard.type(" while saving");

  // Once POST /messages settles, the conversation swaps seamlessly into live edit mode on m-seam with focus preserved.
  const liveEdit = page.locator('.app-message-timeline [data-live-block-editor="edit"][data-live-block-id="m-seam"]');
  await expect(liveEdit).toBeVisible({ timeout: 5_000 });
  await expect(liveEdit).toBeFocused();
  expect(await liveEdit.evaluate((node, original) => node === original, originalEditor)).toBe(true);
  const promotedBox = (await liveEdit.boundingBox())!;
  expect(Math.abs(draftBox.x - promotedBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(draftBox.width - promotedBox.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(draftBox.y - promotedBox.y)).toBeLessThanOrEqual(4);

  // Continue typing without clicking — focus and editing state must remain uninterrupted.
  await page.keyboard.type(" and after");
  await expect(liveEdit).toContainText("first part while saving and after");
  await expect.poll(async () => (await fixtureRequestBodies(page, "conversation-first-message-edit")).at(-1), { timeout: 5_000 })
    .toEqual(expect.objectContaining({ body: "first part while saving and after" }));
});

test("text typed during first pause commit auto-commits and survives channel switch without reverting to first few chars", async ({ page }) => {
  await setupSeamlessNewConversation(page, {
    messageId: "m-mid-commit",
    firstBody: "明明已经",
    editedBody: "明明已经打进去字了，不能只剩前面几个字",
    delayMs: 500,
  });
  await fixtureJson(
    page,
    "channel-general-history",
    "**/api/xmatrix/channels/channel-general/history**",
    { messages: channelHistoryFixture(1, "general"), hasMore: false },
  );

  const composer = await startNewConversation(page);
  const draftEditor = composer.getByLabel("What should happen");
  await expect(draftEditor).toBeFocused();

  await page.keyboard.insertText("明明已经");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"), { timeout: 5_000 })
    .toEqual([expect.objectContaining({ body: "明明已经" })]);

  // Type the rest while POST /messages is still in flight, then STOP typing completely (no post-bind keystrokes).
  await page.keyboard.type("打进去字了，不能只剩前面几个字");

  // Even with zero further keystrokes after bind_in_place, the follow-up PATCH must commit the full text.
  const liveEdit = page.locator('.app-message-timeline [data-live-block-editor="edit"][data-live-block-id="m-mid-commit"]');
  await expect(liveEdit).toBeVisible({ timeout: 5_000 });
  await expect(liveEdit).toContainText("明明已经打进去字了，不能只剩前面几个字");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message-edit"), { timeout: 5_000 })
    .toEqual([expect.objectContaining({ body: "明明已经打进去字了，不能只剩前面几个字" })]);

  // Type a second edit and immediately switch to another channel without waiting for the 450ms pause timer:
  // unmount cleanup must flush the bound block to the created channel instead of discarding the new text.
  await page.keyboard.type("，切换频道也要保留");
  await page.locator(".app-sidebar").getByText("general", { exact: false }).first().click();
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message-edit"), { timeout: 5_000 })
    .toEqual(expect.arrayContaining([
      expect.objectContaining({ body: "明明已经打进去字了，不能只剩前面几个字，切换频道也要保留" }),
    ]));
});
});

for (const { label, context, disableMoveBefore } of [
  { label: "desktop with moveBefore", context: E2E_DESKTOP_CONTEXT, disableMoveBefore: false },
  { label: "desktop without moveBefore", context: E2E_DESKTOP_CONTEXT, disableMoveBefore: true },
  { label: "phone with a live summary", context: E2E_MOBILE_CONTEXT, disableMoveBefore: true },
]) test.describe(label, () => {
  test.use(context);
  test("auto-summon arrival and Agent reply preserve focus and document spacing in a new channel", async ({ page }) => {
    if (disableMoveBefore) {
      await page.addInitScript(() => {
        Object.defineProperty(Element.prototype, "moveBefore", {
          value: undefined,
          configurable: true,
          writable: true,
        });
      });
    }
    const socket = await routeHumanSocket(page);
    await setupSeamlessNewConversation(page, {
      messageId: "m-autosummon",
      firstBody: "帮我排查登录偶发超时",
      editedBody: "帮我排查登录偶发超时，特别是高并发场景",
      delayMs: 120,
    });

    const composer = await (context.isMobile ? startMobileNewConversation(page) : startNewConversation(page));
    const draftEditor = composer.getByLabel("What should happen");
    if (context.isMobile) await draftEditor.tap();
    await expect(draftEditor).toBeFocused();
    const originalEditor = await draftEditor.elementHandle();
    await draftEditor.evaluate((node) => {
      const target = node as HTMLElement & { __e2eBlurCount?: number };
      target.__e2eBlurCount = 0;
      target.addEventListener("blur", () => {
        target.__e2eBlurCount = (target.__e2eBlurCount ?? 0) + 1;
      });
    });

    // The opening POST must match the fixture. A pause between individual
    // keystrokes can legitimately save a prefix before the summon arrives.
    await page.keyboard.insertText("帮我排查登录偶发超时");
    await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"), { timeout: 5_000 })
      .toEqual([expect.objectContaining({ body: "帮我排查登录偶发超时", launch: true })]);

    const liveEdit = page.locator('.app-message-timeline [data-live-block-editor="edit"][data-live-block-id="m-autosummon"]');
    await expect(liveEdit).toBeVisible({ timeout: 5_000 });
    await expect(liveEdit).toBeFocused();

    // Resolve the actual created channel ID from the URL and push live auto-summon + Agent presence + Agent reply.
    const createdChannelId = await page.evaluate(() => {
      const seg = window.location.pathname.split("/").pop() ?? "";
      return seg.includes("--") ? seg.slice(seg.lastIndexOf("--") + 2) : seg;
    });
    const summonId = "xmatrix-summon:m-autosummon";
    socket.send({
      type: "channel_message_received",
      message: {
        messageId: summonId,
        channelId: createdChannelId,
        sequence: 2,
        entityVersion: 1,
        afterMessageId: "m-autosummon",
        from: E2E_USER_SENDER,
        body: "@claude machine:Workstation model:claude-opus-4-6",
        sentAt: "2026-07-01T00:00:02.000Z",
      },
    });
    socket.send({
      type: "channel_updated",
      channel: {
        ...E2E_CHANNEL,
        id: createdChannelId,
        name: "排查登录偶发超时",
        summary: "Investigating login latency",
        messageCount: 2,
        historyHeadSequence: 2,
        memberPresence: {
          "agent-claude-1": {
            kind: "agent",
            id: "agent-claude-1",
            agentName: "claude",
            status: "working",
          },
        },
      },
    });
    socket.send({
      type: "channel_message_received",
      message: {
        messageId: "m-agent-reply",
        channelId: createdChannelId,
        sequence: 3,
        entityVersion: 1,
        afterMessageId: summonId,
        from: { kind: "agent", userId: "agent-claude-1", email: "claude@agent.local", instanceId: "agent-claude-1", label: "claude" },
        body: "正在检查登录链路超时日志。",
        sentAt: "2026-07-01T00:00:03.000Z",
      },
    });

    const summonRow = page.locator(".app-message-row").filter({ hasText: "@claude" }).first();
    const replyRow = page.locator(".app-message-row").filter({ hasText: "正在检查登录链路超时日志" }).first();
    await expect(summonRow).toBeVisible({ timeout: 5_000 });
    await expect(replyRow).toBeVisible({ timeout: 5_000 });

    // Opening tail overlay must never wedge open when rows transition 0 -> 1 -> 2 on an active new channel.
    await expect(page.locator(".app-message-timeline-opening-tail")).toHaveCount(0);

    // Editor DOM identity, focus, and zero-blur invariant hold across the entire summon + reply chain.
    await expect(liveEdit).toBeFocused();
    expect(await liveEdit.evaluate((node, original) => node === original, originalEditor)).toBe(true);
    expect(await liveEdit.evaluate((node) => (node as HTMLElement & { __e2eBlurCount?: number }).__e2eBlurCount)).toBe(0);

    // Measure prose edges, including a wrapped declaration. Row order alone
    // misses extra space introduced by controls or the editor's outer host.
    const summary = page.getByRole("button", { name: "Open channel Summary" });
    if (context.isMobile) await expect(summary).toBeVisible();
    const [first, summon, reply] = await Promise.all([
      liveEdit.boundingBox(),
      summonRow.locator(".rich-message").boundingBox(),
      replyRow.locator(".rich-message").boundingBox(),
    ]);
    expect(summon!.y - (first!.y + first!.height)).toBeCloseTo(8, 0);
    expect(reply!.y - (summon!.y + summon!.height)).toBeCloseTo(8, 0);
    if (context.isMobile) {
      const header = (await summary.boundingBox())!;
      expect(header.y + header.height).toBeLessThanOrEqual(first!.y);
      await expect(page.getByTestId("document-tail-attach")).toBeVisible();
      const prompt = page.getByTestId("document-tail-trigger").getByText("Write, or @agent…");
      await expect(prompt).toHaveCSS("line-height", await liveEdit.evaluate((el) => getComputedStyle(el).lineHeight));
    }

    // Continued typing without clicking lands seamlessly in the exact same first block.
    await page.keyboard.type("，特别是高并发场景");
    await expect(liveEdit).toContainText("帮我排查登录偶发超时，特别是高并发场景");
    await expect.poll(async () => (await fixtureRequestBodies(page, "conversation-first-message-edit")).at(-1), { timeout: 5_000 })
      .toEqual(expect.objectContaining({ body: "帮我排查登录偶发超时，特别是高并发场景" }));
  });
});

test.describe("desktop flow actions", () => {
test.use(E2E_DESKTOP_CONTEXT);
test("+ and Ctrl+N open an empty conversation, and its first message creates it, named from what it asks", async ({ page }) => {
  // A pause between keystrokes can save before Ctrl+Enter. Return a full
  // receipt so the editor can adopt it, just as it does on mobile.
  const body = "@auto fix the flaky login test\\\nand open a PR";
  await setupSeamlessNewConversation(page, {
    messageId: "m-closed", firstBody: body, editedBody: body, delayMs: 0, channelName: "fix the flaky login test",
  });
  await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages: channelHistoryFixture(1, "general"), hasMore: false });

  const composer = await startNewConversation(page);
  await expect(composer).toBeVisible();
  await composer.getByLabel("What should happen").press("Escape");
  await expect(composer).toBeHidden();

  // With a conversation open, + and Ctrl+N still open a new one in its place; Escape brings it back.
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const open = page.getByText("Message 1.", { exact: false }).first();
  await expect(open).toBeVisible();
  await page.locator(".app-sidebar .app-list-create").click();
  await expect(composer).toBeVisible();
  await composer.getByLabel("What should happen").press("Escape");
  await expect(composer).toBeHidden();
  await expect(open).toBeVisible();

  await page.keyboard.press("Control+n");
  await expect(composer).toBeVisible();
  await composer.getByTitle("Open: everyone in the Space can see it").click();
  await expect(composer.getByTitle("Closed: only people you add can see it")).toBeVisible();
  const editor = composer.getByLabel("What should happen");
  await editor.click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("@auto fix the flaky login test");
  // Enter lands declarative summons; Shift+Enter inserts a line break inside the summon draft.
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("and open a PR");
  await page.keyboard.press("ControlOrMeta+Enter");
  await page.screenshot({ path: test.info().outputPath("new-conversation.png") });

  await expect(composer).toBeHidden();
  await expect.poll(() => fixtureRequestBodies(page, "conversation-create")).toEqual([expect.objectContaining({
    spaceId: E2E_SPACE.id, name: "fix the flaky login test", mode: "closed",
    metadata: { createdBy: "web", autoName: true },
  })]);
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"))
    .toEqual([expect.objectContaining({ body })]);
  await expect(page).toHaveURL(new RegExp(`fix-the-flaky-login-test--${CREATED_CHANNEL_ID}`, "u"));
});

test("a new conversation opens at once, its first message pending while the Hub creates it and takes the message", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  // The create waits, and the first message's append is slow (an Agent launch answers only once it is handed over).
  await fixtureChannelCreate(page, "conversation-create", { ...E2E_CHANNEL, name: "check the deploy" }, { held: true });
  await fixtureJson(page, "conversation-first-message", new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"),
    { message: { messageId: "m-1" } }, { method: "POST", delayMs: 5_000 });

  const composer = await startNewConversation(page);
  await composer.getByLabel("What should happen").click();
  await page.keyboard.type("@auto check the deploy");
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect(composer).toBeHidden({ timeout: 2_000 });
  await expect(page).toHaveURL(new RegExp(`check-the-deploy--${CREATED_CHANNEL_ID}`, "u"), { timeout: 2_000 });
  await expect(page.locator(".app-main").getByText("@auto check the deploy").first()).toBeVisible({ timeout: 2_000 });
  await expect(page.locator(".app-message-sending")).toHaveCount(0);
  // The message goes once the conversation exists, and not before.
  expect(await fixtureRequestBodies(page, "conversation-first-message")).toEqual([]);
  await releaseFixture(page, "conversation-create");
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"))
    .toEqual([expect.objectContaining({ body: "@auto check the deploy" })]);
});

test("retrying an unconfirmed opening save preserves later typing in the same block", async ({ page }) => {
  const firstBody = "打开文档时查看更改";
  const editedBody = `${firstBody}，按最近修改排序`;
  const messageId = "opening-retry";
  await setupSeamlessNewConversation(page, { firstBody, editedBody, messageId, delayMs: 0 });
  const append = new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u");
  await fixtureJson(page, "opening-send-first", append, { error: "Opening send was interrupted" },
    { method: "POST", status: 409 });

  const composer = await startNewConversation(page);
  const editor = composer.getByLabel("What should happen");
  await editor.fill(firstBody);
  await expect(composer.getByText(/retry the first save/u)).toBeVisible();
  await expect(editor).toContainText(firstBody);
  await fixtureJson(page, "opening-send-retry", append, {
    message: { messageId, channelId: "echoed", body: firstBody, sequence: 1, entityVersion: 1,
      from: E2E_USER_SENDER, sentAt: "2026-07-01T00:00:00.000Z" },
  }, { method: "POST", echoChannelId: true });
  await editor.press("End");
  await page.keyboard.insertText("，按最近修改排序");
  await expect(editor).toContainText(editedBody);
  await editor.press("ControlOrMeta+Enter");

  const liveEdit = page.locator(`[data-live-block-editor="edit"][data-live-block-id="${messageId}"]`);
  await expect(liveEdit).toContainText(editedBody);
  const first = await fixtureRequestBodies(page, "opening-send-first");
  expect(first).toEqual([expect.objectContaining({ body: firstBody, clientMessageId: expect.any(String) })]);
  expect(await fixtureRequestBodies(page, "opening-send-retry")).toEqual([
    expect.objectContaining({ body: firstBody, clientMessageId: first[0]!.clientMessageId }),
  ]);
  await expect.poll(async () => (await fixtureRequestBodies(page, "conversation-first-message-edit")).at(-1))
    .toEqual(expect.objectContaining({ body: editedBody }));
});

test("a lost create receipt keeps the opening text and appends it to the original channel", async ({ page }) => {
  const body = "打开文档时显示最近的更改";
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await fixtureChannelCreate(page, "opening-create", { ...E2E_CHANNEL, name: body }, { loseFirstReceipt: true });
  await fixtureJson(page, "opening-send", new RegExp(`/api/xmatrix/channels/${CREATED_CHANNEL_ID}/messages$`, "u"), {
    message: { messageId: "opening-block", channelId: "echoed", sequence: 1, entityVersion: 1,
      body, from: E2E_USER_SENDER, sentAt: "2026-07-01T00:00:00.000Z" },
  }, { method: "POST", echoChannelId: true });

  const composer = await startNewConversation(page);
  await composer.getByLabel("What should happen").fill(body);
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect.poll(() => fixtureRequestBodies(page, "opening-send")).toEqual([
    expect.objectContaining({ body }),
  ]);
  const creates = await fixtureCreatedChannelIds(page, "opening-create");
  expect(creates).toHaveLength(2);
  expect(creates[1]).toBe(creates[0]);
  await expect(page).toHaveURL(new RegExp(`--${creates[0]}$`, "u"));
  await expect(page.locator(".app-message-timeline")).toContainText(body);
});

test("an open draft gives way to every other rail destination and does not come back", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const composer = page.getByTestId("new-conversation");
  const rail = page.locator(".app-rail");
  // The Agents destination's page is headed System Overview (#1841).
  for (const [label, heading] of [["Agents", "System Overview"], ["Settings", "Settings"]] as const) {
    // A destination with a list of its own shows it in the conversation list's place.
    await rail.getByRole("button", { name: "Workspace", exact: true }).click();
    await page.locator(".app-sidebar .app-list-create").click();
    await expect(composer).toBeVisible();
    await rail.getByRole("button", { name: label, exact: true }).click();
    await expect(composer).toBeHidden();
    await expect(page.locator(".app-main").getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
  }
  await rail.getByRole("button", { name: "Workspace", exact: true }).click();
  await expect(composer).toBeHidden();
});

test("clicking blank paper or header chrome on an empty new flow never drops back into the previous channel", async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL] });
  const created = { ...E2E_CHANNEL, name: "fresh flow after canvas click" };
  await fixtureConversationCreate(page, created);
  await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**",
    { messages: channelHistoryFixture(1, "general"), hasMore: false });
  await fixtureJson(page, "general-messages-post", "**/api/xmatrix/channels/channel-general/messages",
    { message: { messageId: "m-unexpected" } }, { method: "POST" });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const previousMessage = page.locator(".app-message-timeline .rich-message").filter({ hasText: "Message 1." }).first();
  await expect(previousMessage).toBeVisible();

  await page.locator(".app-sidebar .app-list-create").click();
  const composer = page.getByTestId("new-conversation");
  const editor = composer.getByLabel("What should happen");
  await expect(composer).toBeVisible();
  await expect(previousMessage).toBeHidden();
  await expect(editor).toBeFocused();

  // Click the blank paper well below the 1-line editor: must stay in New flow and refocus the editor.
  const timeline = composer.locator(".app-message-timeline");
  const timelineBox = (await timeline.boundingBox())!;
  await page.mouse.click(timelineBox.x + timelineBox.width / 2, timelineBox.y + timelineBox.height - 80);
  await expect(composer).toBeVisible();
  await expect(previousMessage).toBeHidden();
  await expect(editor).toBeFocused();

  // Click outside the editor onto the draft header title: must stay in New flow and never leak keystrokes to the previous channel.
  await composer.locator(".app-panel-header").getByText("New flow", { exact: true }).click();
  await expect(composer).toBeVisible();
  await expect(previousMessage).toBeHidden();

  // Refocus by clicking blank paper, type, and send: must create a brand-new channel, never post to general.
  await page.mouse.click(timelineBox.x + timelineBox.width / 2, timelineBox.y + timelineBox.height - 80);
  await expect(editor).toBeFocused();
  await page.keyboard.type("fresh flow after canvas click");
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect(composer).toBeHidden();
  await expect.poll(() => fixtureRequestBodies(page, "conversation-create")).toEqual([expect.objectContaining({
    spaceId: E2E_SPACE.id,
    name: "fresh flow after canvas click",
  })]);
  await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message"))
    .toEqual([expect.objectContaining({ body: "fresh flow after canvas click" })]);
  expect(await fixtureRequestBodies(page, "general-messages-post")).toEqual([]);
});
});

test.describe("on a phone", () => {
  test.use(E2E_MOBILE_CONTEXT);
  test("a ready collaborator survives explicit send and leaves when the launch is cancelled", async ({ page }) => {
    const socket = await routeHumanSocket(page);
    await setupSeamlessNewConversation(page, {
      messageId: "m-cancel", firstBody: "check this", editedBody: "check this", delayMs: 0,
    });
    await fixtureStandby(page, "ready");
    const composer = await startMobileNewConversation(page);
    await expect(composer.getByText("Ready", { exact: true })).toBeVisible();
    await composer.getByLabel("What should happen").tap();
    await page.keyboard.type("check this");
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(composer).toBeHidden();
    const name = page.locator(".app-message-surface").getByText("@claude", { exact: true });
    await expect(name).toBeVisible();
    await expect.poll(() => fixtureRequestBodies(page, "conversation-first-message")).not.toEqual([]);
    const [channelId] = await fixtureCreatedChannelIds(page, "conversation-create");
    const now = new Date().toISOString();
    await fixtureJson(page, "cancelled-launch", `**/api/xmatrix/channels/${channelId}/agent-launches/query`, {
      launches: [{ launchId: "cancelled", sourceMessageId: "m-cancel", channelId, instanceId: `${channelId}:1`,
        runId: "run", state: "cancelled", targetName: "claude", createdAt: now, updatedAt: now, attempt: 0, retryable: false }],
    });
    socket.send({ type: "observable_event", event: { id: "cancelled", type: "channel_invocations_changed",
      channelId, workspaceUserId: "system:xmatrix", timestamp: now, metadata: {} } });
    await expect(name).toHaveCount(0);
  });

  test("the + on the Channels list pushes an empty conversation, and sending opens it", async ({ page }) => {
    // The screenshot can outlast the pause-to-save interval. A real receipt
    // must support both a pause and the explicit send that follows it.
    await setupSeamlessNewConversation(page, {
      messageId: "m-phone", firstBody: "check the release", editedBody: "check the release", delayMs: 0,
    });

    const composer = await startMobileNewConversation(page);
    await expect(composer).toBeVisible();
    await expect(page.getByText("New flow", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Back to channels" }).tap();
    await expect(composer).toBeHidden();
    await page.getByRole("button", { name: "New flow" }).tap();
    const editor = composer.getByLabel("What should happen");
    await editor.tap();
    await page.keyboard.type("check the release");
    await page.screenshot({ path: test.info().outputPath("new-conversation-phone.png") });
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(composer).toBeHidden();
    await expect.poll(() => fixtureRequestBodies(page, "conversation-create")).toEqual([expect.objectContaining({
      name: "check the release", metadata: { createdBy: "web", autoName: true } })]);
    await expect(page).toHaveURL(new RegExp(`check-the-release--${CREATED_CHANNEL_ID}`, "u"));

    // Back from the conversation its first message made is its Space's list, not the conversation again.
    await page.goBack();
    await expect(page).toHaveURL(/\/app\/personal-sspaceperso\/channels$/);
    await expect(page.getByTestId("mobile-flow-list")).toBeVisible();
  });

  test("new conversation opens as a clean document surface on mobile with topbar controls and seamless paper", async ({ page }) => {
    const registrations = ["claude", "codex", "antigravity", "grok"].map((harness) => ({
      key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness },
      displayName: harness,
      machineName: "My Mac",
      models: [],
    }));
    await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL], registrations });
    const composer = await startMobileNewConversation(page);
    await expect(composer).toBeVisible();
    await expect(composer.getByTestId("new-conversation-starters")).toHaveCount(0);
    await expect(composer.getByText(/to paste images/u)).toHaveCount(0);
    // Paper canvas stays pure: no floating visibility pill or Photo / Video label;
    // the inline attach icon reuses LiveBlockEditor's single unified attachment path.
    await expect(composer.getByTestId("live-block-attach-button")).toBeVisible();
    await expect(composer.getByTestId("mobile-new-conversation-visibility")).toHaveCount(0);
    await expect(composer).not.toContainText("Photo / Video");
    await expect(composer).not.toContainText("Open");
    // Top bar holds only the visibility toggle (no duplicate topbar attach button).
    const topbar = page.locator(".app-topbar:not([aria-hidden=true])");
    await expect(topbar.getByTestId("mobile-new-conversation-attach")).toHaveCount(0);
    const visibilityButton = topbar.getByTestId("mobile-new-conversation-visibility");
    await expect(visibilityButton).toBeVisible();
    await expect(visibilityButton).toHaveAttribute("aria-pressed", "false");
    // Top bar and paper surface share the exact same warm paper tone (no horizontal seam).
    const [topbarBg, surfaceBg] = await Promise.all([
      topbar.evaluate((el) => getComputedStyle(el).backgroundColor),
      composer.evaluate((el) => getComputedStyle(el).backgroundColor),
    ]);
    expect(topbarBg).toBe(surfaceBg);
    await page.screenshot({ path: test.info().outputPath("new-conversation-clean-phone.png") });
    await visibilityButton.tap();
    await expect(visibilityButton).toHaveAttribute("aria-pressed", "true");
    await visibilityButton.tap();
    await expect(visibilityButton).toHaveAttribute("aria-pressed", "false");
  });
});
