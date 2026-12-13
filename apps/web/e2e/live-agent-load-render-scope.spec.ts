import { installRenderCounter } from "./render-counts";
import { expect, test } from "./fixtures";
import { E2E_DESKTOP_CONTEXT, FIXTURE_AGENT_REGISTRATION, conversationOpened, fixtureJson, fixtureRequestBodies, fixtureRequests, openChannelDetails } from "./workspace-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

const CHANNEL_COUNT = 40;
const space = workingAgentsSpace(CHANNEL_COUNT, "load");
const messages = channelHistory(40, "load-message", (row) => `Load row ${row}: a **status** update with \`code\`.`);

/**
 * Dozens of Agents working at once stream presence and activity for every
 * conversation. Each report must re-render what it concerns - its own
 * conversation's row - and leave the open conversation's messages alone.
 * Rendering the whole list and every visible message (Markdown included) per
 * report is what made a busy Space stutter in the desktop app. React commits
 * are counted through the DevTools hook, so host speed cannot move the result.
 */
for (const delivery of ["cards", "digest"] as const) test(`Agents in other conversations re-render only their own rows (${delivery})`, async ({ page }) => {
  await installRenderCounter(page);
  const send = await openWorkingAgentsSpace(page, space, messages, "Load row 40:");
  // The last conversation is below the fold: the list only mounts rows near the viewport.
  await expect(page.locator(`[data-channel-row-id="${space.channelId(1)}"]`)).toBeVisible();
  await conversationOpened(page);

  await page.evaluate(() => {
    (window as unknown as { __renderCounts: { counting: boolean } }).__renderCounts.counting = true;
  });
  const reports = CHANNEL_COUNT - 1;
  const digest: unknown[] = [];
  for (let index = 1; index <= reports; index += 1) {
    const activity = `Running step ${index}`;
    // Exercise both current cards and compatible whole-Channel snapshots.
    const frames = space.report(index, activity);
    if (delivery === "digest") digest.push(frames[0].agent);
    else {
      for (const frame of frames) send(frame);
      // Independent reports stay separate; a digest exercises one multi-Instance flush.
      await page.waitForTimeout(20);
    }
  }
  if (delivery === "digest") send({ type: "presence_digest", agents: digest });
  // Frames are applied as they arrive; give the last ones a moment to commit.
  await page.waitForTimeout(500);
  const counts = await page.evaluate(() =>
    (window as unknown as { __renderCounts: { navRows: number; messageRows: number; workspaceViews: number; commits: number } }).__renderCounts);
  console.log(`[live-agent-load] ${reports} reports: ${JSON.stringify(counts)}`);

  expect(counts.commits).toBeGreaterThan(0);
  // The open conversation is none of theirs: its messages never re-render.
  expect(counts.messageRows).toBe(0);
  expect(counts.workspaceViews).toBe(0);
  // Each report touches its own row; the other 39 stay as they were.
  expect(counts.navRows).toBeGreaterThan(0);
  expect(counts.navRows).toBeLessThanOrEqual(reports * 2);
});

test("select all from an unchanged block includes a reply received since it mounted", async ({ page }) => {
  await installRenderCounter(page);
  const send = await openWorkingAgentsSpace(page, space, messages, "Load row 40:");
  await conversationOpened(page);
  await page.evaluate(() => {
    (window as unknown as { __renderCounts: { counting: boolean } }).__renderCounts.counting = true;
  });
  const last = messages.at(-1)!;
  const reply = { ...last, sequence: 41, messageId: "new-reply", body: "Reply after mount", sentAt: new Date().toISOString() };
  send({ type: "channel_message_received", message: reply });
  await expect(page.locator('[id="message:new-reply"]')).toBeVisible();
  const rendered = await page.evaluate(() =>
    (window as unknown as { __renderCounts: { messageRows: number } }).__renderCounts.messageRows);
  expect(rendered).toBe(1);

  await page.locator(`[id="message:${last.messageId}"] .rich-message`).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.locator('[id="message:new-reply"][data-flow-all-selected="true"]')).toBeVisible();
  const copied = await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    window.dispatchEvent(new ClipboardEvent("copy", { clipboardData, cancelable: true }));
    return clipboardData.getData("text/plain");
  });
  expect(copied).toBe([...messages, reply].map(row => row.body).join("\n\n"));
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-flow-all-selected]")).toHaveCount(0);
});

test("background messages and Hub read acknowledgements keep open Flow rows isolated", async ({ page }) => {
  await installRenderCounter(page);
  const last = messages.at(-1)!;
  const send = await openWorkingAgentsSpace(page, space, messages, "Load row 40:", {
    fixtures: async () => {
      await fixtureJson(page, "channel-read", "**/api/xmatrix/channels/*/read", {
        readSequence: last.sequence,
      });
    },
  });
  await conversationOpened(page);
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    const counts = (window as unknown as {
      __renderCounts: { navRows: number; messageRows: number; workspaceViews: number; commits: number; counting: boolean };
    }).__renderCounts;
    counts.navRows = 0;
    counts.messageRows = 0;
    counts.workspaceViews = 0;
    counts.commits = 0;
    counts.counting = true;
  });

  // 1. Background messages across other Flows must not re-render open Flow rows.
  const baseMs = Date.now();
  for (let index = 1; index <= 20; index += 1) {
    const channelId = space.channelId(index);
    const agent = space.agents[index % space.agents.length];
    send({
      type: "channel_message_received",
      message: {
        ...messages[0],
        channelId,
        messageId: `bg-msg-${index}`,
        sequence: 2,
        body: `Background update ${index}`,
        sentAt: new Date(baseMs + index * 20).toISOString(),
        from: {
          kind: "agent",
          identityId: agent.id,
          userId: agent.userId,
          label: agent.name,
          email: agent.email,
        },
      },
    });
  }
  await page.waitForTimeout(700);
  const afterBackground = await page.evaluate(() =>
    (window as unknown as { __renderCounts: { messageRows: number; navRows: number } }).__renderCounts);
  expect(afterBackground.messageRows).toBe(0);

  // 2. Open-Flow replies acknowledged with a real `readSequence` render each new row once.
  const openReplies = 5;
  for (let step = 1; step <= openReplies; step += 1) {
    const nextSequence = last.sequence + step;
    await fixtureJson(page, "channel-read", "**/api/xmatrix/channels/*/read", {
      readSequence: nextSequence,
    });
    send({
      type: "channel_message_received",
      message: {
        ...last,
        sequence: nextSequence,
        messageId: `open-read-ack-${step}`,
        body: `Open reply ${step}`,
        sentAt: new Date(baseMs + 2000 + step * 150).toISOString(),
      },
    });
    await expect(page.locator(`[id="message:open-read-ack-${step}"]`)).toBeVisible();
    await page.waitForTimeout(120);
  }
  await expect.poll(async () => {
    const bodies = await fixtureRequestBodies(page, "channel-read");
    return bodies.flatMap((body) => (typeof body.sequence === "number" ? [body.sequence] : [])).at(-1) ?? 0;
  }).toBe(last.sequence + openReplies);
  await page.waitForTimeout(300);

  const afterOpen = await page.evaluate(() =>
    (window as unknown as { __renderCounts: { messageRows: number; workspaceViews: number } }).__renderCounts);
  expect(afterOpen.messageRows).toBe(openReplies);
});

test("current-Channel activity leaves Markdown alone and opens the latest owned trace from the Agents rail", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const current = workingAgentsSpace(1, "current", { intent: "Verify current work" });
  const agent = current.agents[0];
  const messages = channelHistory(40, "current-message", row => `Current row ${row}: **unchanged**.`)
    .map(message => ({ ...message, sentAt: new Date(Date.parse(message.sentAt) + message.sequence * 600_000).toISOString(),
      from: { kind: "agent", identityId: agent.id, userId: agent.userId,
      label: "agent0:1", instanceId: agent.instances[0].id, channelInstanceId: "1", instanceLabel: "agent0:1",
      email: agent.email } }));
  await installRenderCounter(page);
  // Current Hubs discover cards through presence, not an agent_list roster.
  const send = await openWorkingAgentsSpace(page, { ...current, agents: [] }, messages, "Current row 40:");
  await fixtureJson(page, "current-trace", `**/api/xmatrix/trace/instances/${agent.instances[0].id}/events?**`,
    { availability: "available", complete: true, events: [], cursor: null, nextCursor: null });
  await conversationOpened(page);
  // Establish the authoritative snapshot after the opening/read acknowledgement.
  for (const frame of current.report(0, "Working")) send(frame);
  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
  const rail = await openChannelDetails(page);
  await expect(rail.getByRole("button", { name: /^Open @agent0\b/u })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    (window as unknown as { __renderCounts: { counting: boolean } }).__renderCounts.counting = true;
  });
  for (let step = 1; step <= 30; step += 1) {
    for (const frame of current.report(0, `Current step ${step}`)) send(frame);
    await page.waitForTimeout(20);
  }
  await expect(rail.getByRole("button", { name: /^Open @agent0\b/u })).toBeVisible();
  await page.waitForTimeout(50);
  const counts = await page.evaluate(() =>
    (window as unknown as { __renderCounts: { messageRows: number; workspaceViews: number; workDocks: number; workAvatars: number } }).__renderCounts);
  expect(counts.messageRows).toBe(0);
  expect(counts.workspaceViews).toBe(0);
  // Opening Trace from the Agents rail resolves the latest live Instance and fetches its trace.
  await rail.getByRole("button", { name: /^Open @agent0\b/u }).click();
  await expect(page.getByRole("dialog").getByText("Current step 30", { exact: true })).toBeVisible();
  await expect.poll(async () => (await fixtureRequests(page, "current-trace")).length).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // A changed task must still repaint the rail row.
  const taskChannel = current.report(0, "Current step 30")[1].channel!;
  const member = taskChannel.memberPresence[agent.id];
  send({ type: "channel_updated", channel: { ...taskChannel, memberPresence: {
    ...taskChannel.memberPresence, [agent.id]: { ...member, instances: member.instances.map((instance: typeof agent.instances[number]) =>
      ({ ...instance, intent: "Verify next task" })) },
  } } });
  await expect(rail).toContainText("Verify next task");
  const taskCounts = await page.evaluate(() =>
    (window as unknown as { __renderCounts: { workDocks: number; workAvatars: number } }).__renderCounts);
  expect(taskCounts.workDocks).toBeGreaterThan(0);
  expect(taskCounts.workAvatars).toBeGreaterThan(0);
  // Desktop ChannelHeader no longer renders a Channel details drawer toggle button.
  const header = page.locator(".app-main .app-panel-header").first();
  await expect(header.getByRole("button", { name: "Channel details" })).toHaveCount(0);
  send({ type: "instance_records", records: [{ ...agent.instances[0], agentName: agent.name,
    registration: FIXTURE_AGENT_REGISTRATION, status: "offline", revision: { version: 2, sequence: 0 } }] });
  const row40 = page.locator('[id="message:current-message-40"]');
  await row40.getByText("Current row 40:").click({ button: "right" });
  const provenance = page.getByTestId("block-context-menu").getByTestId("block-provenance");
  await expect(provenance.getByText("instance offline", { exact: true })).toBeVisible();
  await expect(row40.locator('[data-live-block-resting="true"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("block-context-menu")).toHaveCount(0);
  // A second right-click on the already-focused resting block still opens the menu
  // and leaves immediate Shift+Tab -> Tab keyboard promotion working.
  await row40.getByText("Current row 40:").click({ button: "right" });
  await expect(page.getByTestId("block-context-menu")).toBeVisible();
  await expect(row40.locator('[data-live-block-resting="true"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("block-context-menu")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(row40.locator('[data-live-block-resting="true"]')).toHaveCount(0);
  await expect(row40.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();
  await page.keyboard.press("Escape");
  // Presence-discovered cards remain searchable while the shell uses its
  // stable catalog snapshot and the Hub sends an empty agent_list.
  await page.keyboard.press("Control+f");
  const search = page.getByRole("dialog", { name: "Search workspace" });
  await search.getByRole("textbox").fill("from:agent0");
  await expect(search.getByRole("button", { name: /agent0.*Agent/ })).toBeVisible();
});
