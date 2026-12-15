import { expect, test, type Page } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, routeHumanSocket, type HumanSocketFrame } from "./workspace-fixtures";

test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 800, width: 1280 } });

type ClientFrame = HumanSocketFrame & { device?: { capabilities?: string[] } };

async function openSavedFollowUp(page: Page) {
  const space = workingAgentsSpace(1, "followup");
  const agent = space.agents[0]!;
  const instance = agent.instances[0]!;
  const from = {
    kind: "agent", label: agent.name, userId: agent.userId, email: agent.email,
    identityId: agent.id, instanceId: instance.id, instanceLabel: instance.label,
  };
  const history = channelHistory(3, "turn", (row) => ["What is analytics?", "It measures usage.", "Could we build this?"][row - 1]!);
  const question = { ...history[2]!, entityVersion: 1 };
  const send = await openWorkingAgentsSpace(page, space, [history[0], { ...history[1], from }], history[1]!.body, {
    fixtures: async () => {
      await fixtureJson(page, "followup-post", "**/api/xmatrix/channels/channel-general/messages",
        { message: question }, { method: "POST" });
      await fixtureJson(page, "followup-patch", "**/api/xmatrix/channels/channel-general/messages/turn-3",
        { message: { ...question, entityVersion: 2, body: "Could we build this?追问" } }, { method: "PATCH" });
      await fixtureRule(page, {
        id: "followup-read", pattern: "**/api/xmatrix/channels/*/read", responder: { kind: "channelRead" },
      });
    },
  });
  await page.getByTestId("document-tail-trigger").click();
  const editor = page.getByTestId("document-tail-slot").locator("[data-live-block-editor]");
  await editor.fill(question.body);
  await expect(editor).toHaveAttribute("data-live-block-id", question.messageId);
  return { editor, from, question, send };
}

async function startChineseFollowUp(page: Page) {
  const draft = await openSavedFollowUp(page);
  await page.keyboard.press("End");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "zhuiwen", selectionStart: 7, selectionEnd: 7 });
  return { ...draft, cdp };
}

test("a streaming answer follows the still-focused auto-saved question in an existing Flow", async ({ page }) => {
  const { editor, from, question, send, cdp } = await startChineseFollowUp(page);
  const original = await editor.elementHandle();
  const answer = { messageId: "answer", channelId: question.channelId, from, parentMessageId: question.messageId };
  send({
    type: "channel_block_state", channelId: answer.channelId, blockId: answer.messageId,
    entityVersion: 0, liveRev: 1, status: "streaming", from,
    placement: { underMessageId: question.messageId }, body: "Yes, start small.",
  });
  const row = page.locator('[data-timeline-row-id="message:answer"]');
  await expect(row).toContainText("Yes, start small.");
  const assertOrder = async () => {
    const prior = page.locator('[data-timeline-row-id="message:turn-2"]');
    const box = (await editor.boundingBox())!;
    expect((await prior.boundingBox())!.y).toBeLessThan(box.y);
    expect((await row.boundingBox())!.y).toBeGreaterThanOrEqual(box.y + box.height);
    await expect(editor).toBeFocused();
    expect(await editor.evaluate((node, first) => node === first, original)).toBe(true);
  };
  await assertOrder();
  send({
    type: "channel_message_received",
    message: { ...answer, sequence: 4, entityVersion: 1, body: "Yes, start small. Track visits.", sentAt: "2026-07-01T00:00:03.000Z" },
  });
  await expect(row).toContainText("Track visits.");
  await assertOrder();
  await cdp.send("Input.insertText", { text: "追问" });
  await expect(editor).toHaveText("Could we build this?追问");
  await expect.poll(async () => (await fixtureRequestBodies(page, "followup-read")).at(-1)?.sequence).toBe(4);
  await page.getByTestId("document-tail-trigger").click();
  await expect(editor).toHaveAttribute("data-live-block-editor", "insert");
  const questionRow = page.locator('[data-live-block-id="turn-3"]');
  await expect(questionRow).toHaveText("Could we build this?追问");
  expect((await questionRow.boundingBox())!.y).toBeLessThan((await row.boundingBox())!.y);
  expect((await row.boundingBox())!.y).toBeLessThan((await editor.boundingBox())!.y);
});

test("moving an answer across a live question preserves the current Chinese composition", async ({ page }) => {
  const { editor, from, question, send, cdp } = await startChineseFollowUp(page);
  const answer = {
    messageId: "moved", channelId: question.channelId, from, sequence: 4, entityVersion: 1,
    position: "0000000000000000002V", body: "Here is the answer.", sentAt: "2026-07-01T00:00:03.000Z",
  };
  const row = page.locator('[data-timeline-row-id="message:moved"]');
  send({ type: "channel_message_received", message: answer });
  await expect(row).toBeVisible();
  const distance = async () => (await row.boundingBox())!.y - (await editor.boundingBox())!.y;
  await expect.poll(distance).toBeLessThan(0);
  send({
    type: "channel_message_updated", channelId: question.channelId,
    message: {
      ...answer, entityVersion: 2, movedAt: "2026-07-01T00:00:04.000Z",
      position: "0000000000000000003V", parentMessageId: question.messageId,
    },
  });
  await expect.poll(distance).toBeGreaterThan(0);
  await expect(editor).toBeFocused();
  await expect(editor).toBeInViewport();
  await cdp.send("Input.insertText", { text: "追问" });
  await expect(editor).toHaveText("Could we build this?追问");
});

async function openLongAnswer(page: Page) {
  const { editor, from, question, send } = await openSavedFollowUp(page);
  const paragraphs = Array.from({ length: 50 }, (_, index) => `Paragraph ${index}`).join("\n\n");
  for (const [index, body] of [paragraphs, "End of answer"].entries()) {
    send({
      type: "channel_message_received",
      message: {
        messageId: `answer-${index}`, channelId: question.channelId, parentMessageId: question.messageId,
        sequence: 4 + index, entityVersion: 1, from, body, sentAt: `2026-07-01T00:00:0${3 + index}.000Z`,
      },
    });
  }
  const last = page.locator('[data-timeline-row-id="message:answer-1"]');
  await expect(last).toContainText("End of answer");
  return { editor, last };
}

test("long replies leave the question in view until the author jumps to the end", async ({ page }) => {
  const { editor, last } = await openLongAnswer(page);
  const jump = page.getByTestId("timeline-jump-to-tail");
  const lastRead = async () => (await fixtureRequestBodies(page, "followup-read")).at(-1)?.sequence;
  await expect(jump).toBeVisible();
  await expect(editor).toBeFocused();
  await expect(editor).toBeInViewport();
  await expect(last).not.toBeInViewport();
  await expect.poll(lastRead).toBe(4);
  await last.scrollIntoViewIfNeeded();
  await expect(editor).toBeFocused();
  await expect.poll(lastRead).toBe(5);
  await editor.scrollIntoViewIfNeeded();
  await jump.click();
  await expect(last).toBeInViewport();
  await expect(editor).toHaveCount(0);
});

test("finishing a question keeps the middle of a long reply in view", async ({ page }) => {
  const { editor } = await openLongAnswer(page);
  const middle = page.getByText("Paragraph 24", { exact: true });
  await middle.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const top = (await middle.boundingBox())!.y;
  await editor.blur();
  await expect(page.getByTestId("document-tail-slot")).toHaveCount(0);
  await expect(middle).toBeInViewport();
  await expect.poll(async () => Math.abs((await middle.boundingBox())!.y - top)).toBeLessThan(4);
});

/**
 * What an Agent writes is shown while it writes it (docs: the live output
 * contract). The Hub here is the fixture socket: the page declares the
 * capability, asks for the watch after it has focused the Channel, shows the
 * Instance's state in its work row in the timeline, and draws a marked reply as a row that
 * the committed message then takes over without the row being made again.
 */
test("a reply an Agent is writing grows in the timeline and becomes its message in place", async ({ page }) => {
  const space = workingAgentsSpace(1, "live");
  const instanceId = space.agents[0]!.instances[0]!.id;
  const sent: ClientFrame[] = [];
  const send = await openWorkingAgentsSpace(page, space, channelHistory(3, "said", (row) => `Earlier message ${row}`),
    "Earlier message 3", {
      routeSocket: (target, onFrame) => routeHumanSocket(target, (frame, reply, connection) => {
        sent.push(frame);
        onFrame(frame, reply, connection);
      }),
    });

  expect(sent.find((frame) => frame.type === "human_connect")?.device?.capabilities).toContain("instance_live_v1");
  expect(sent.find((frame) => frame.type === "human_connect")?.device?.capabilities).toContain("block_stream_v1");
  await expect.poll(() => sent.some((frame) => frame.type === "user_watch_channel_live" && frame.channelId === E2E_CHANNEL.id),
    { message: "the open Channel has a live Instance, so its watch is asked for" }).toBe(true);
  const types = sent.map((frame) => `${frame.type}:${frame.channelId ?? ""}`);
  expect(types.indexOf(`user_focus_channel:${E2E_CHANNEL.id}`)).toBeGreaterThanOrEqual(0);
  expect(types.indexOf(`user_watch_channel_live:${E2E_CHANNEL.id}`)).toBeGreaterThan(types.indexOf(`user_focus_channel:${E2E_CHANNEL.id}`));

  let seq = 0;
  const startedAt = Date.now();
  const live = (fields: Record<string, unknown>) => {
    const state = (fields.state as string | undefined) ?? "writing";
    const blockId = (fields.replyMessageId as string | undefined) ?? (fields.anchorMessageId as string | undefined);
    const object = state === "tool"
      ? [fields.toolName, fields.toolDetail].filter(Boolean).join(" · ") || undefined
      : undefined;
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: instanceId, name: space.agents[0]!.instances[0]!.label },
        ...(blockId ? { blockId } : {}),
        verb: state,
        ...(object ? { object } : {}),
        since: startedAt,
      },
    });
    send({
      type: "instance_live", instanceId, channelId: E2E_CHANNEL.id, seq: ++seq, segmentId: "segment-1", state: "writing", ...fields,
    });
  };
  const timeline = page.locator(".app-message-timeline");

  // Live work renders directly inside the Agent's pure solid-color cursor pill (zero standalone LiveWorkFold row),
  // and clicking the cursor opens CursorInstancePopover with live steps, Trace, and Stop.
  live({ state: "thinking" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toBeVisible();
  live({ state: "tool", toolName: "Bash", toolDetail: "pnpm test" });
  await expect(timeline.locator(".app-work-fold")).toHaveCount(0);
  const liveCursorFlag = timeline.locator('[data-working-cursor-flag="true"]').first();
  await expect(liveCursorFlag).toBeVisible();
  await expect(liveCursorFlag).toContainText(space.agents[0]!.instances[0]!.label);
  await expect(liveCursorFlag).toContainText(/Bash · pnpm test \d+s/u);
  await expect(timeline.getByRole("status", { name: "Bash · pnpm test", exact: true })).toBeVisible();
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toHaveCount(0);
  const livePillStyle = await liveCursorFlag.evaluate((node) => {
    const s = getComputedStyle(node);
    return { bg: s.backgroundColor, color: s.color };
  });
  expect(livePillStyle.bg).not.toBe("rgba(0, 0, 0, 0)");
  expect(livePillStyle.color).toBe("rgb(255, 255, 255)");
  live({ state: "tool", toolName: "Read", toolDetail: "live-work-mark.tsx" });
  await expect(liveCursorFlag).toContainText(/Read · live-work-mark\.tsx \d+s/u);
  live({ state: "thinking" });
  await expect(liveCursorFlag).toContainText(/Thinking \d+s/u);
  await liveCursorFlag.click();
  const popover = page.getByTestId("cursor-instance-popover");
  await expect(popover).toBeVisible();
  await expect(popover).toContainText(/2 actions/u);
  const stepsBox = popover.getByTestId("cursor-popover-work-steps");
  await expect(stepsBox.locator(".app-work-fold-tool").first()).toHaveText("Bash");
  await expect(stepsBox.getByText("pnpm test")).toHaveCount(1);
  await expect(stepsBox.getByText("live-work-mark.tsx")).toHaveCount(1);
  await expect(stepsBox.getByText("Thinking…")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("live-work-cursor-popover.png"), fullPage: false });
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);

  // Text that stays local to the Run is never a row.
  live({ append: "private scratch text" });
  await expect(timeline.getByRole("status", { name: "Writing", exact: true })).toBeVisible();
  await expect(timeline.getByText("private scratch text")).toHaveCount(0);

  const agent = space.agents[0]!;
  const agentFrom = {
    kind: "agent",
    label: agent.name,
    userId: "e2e-user",
    email: agent.email,
    identityId: agent.id,
    instanceId,
    channelInstanceId: "1",
    instanceLabel: agent.instances[0]!.label,
  };
  const liveRevs = new Map<string, number>();
  const streamBlock = (blockId: string, opts: { append?: string; abandoned?: boolean }) => {
    const prev = liveRevs.get(blockId) ?? 0;
    const next = prev + 1;
    liveRevs.set(blockId, next);
    if (opts.abandoned) {
      send({
        type: "channel_block_state",
        channelId: E2E_CHANNEL.id,
        blockId,
        entityVersion: 0,
        liveRev: next,
        status: "abandoned",
      });
      return;
    }
    send({
      type: "working_presence",
      channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: instanceId, name: agent.instances[0]!.label },
        blockId,
        verb: "writing",
        since: startedAt,
      },
    });
    send({
      type: "channel_block_state",
      channelId: E2E_CHANNEL.id,
      blockId,
      entityVersion: 0,
      liveRev: next,
      status: "streaming",
      ...(prev === 0
        ? { body: opts.append ?? "", from: agentFrom }
        : { baseLiveRev: prev, append: opts.append ?? "" }),
    });
  };

  // A frame for another Channel, or a stream frame without sender metadata, draws nothing.
  send({
    type: "channel_block_state",
    channelId: "channel-elsewhere",
    blockId: "reply-elsewhere",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "from another channel",
    from: agentFrom,
  });
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "reply-unknown",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "from nobody",
  });

  // A streamed block is a row from its first words, drawn as Markdown, and marked as still being written.
  streamBlock("reply-live-1", { append: "The answer is **for" });
  streamBlock("reply-live-1", { append: "ty-two**" });
  const row = page.locator('[data-timeline-row-id="message:reply-live-1"]');
  await expect(row).toContainText("The answer is forty-two");
  await expect(row.locator("strong")).toHaveText("forty-two");
  await expect(row.getByRole("status", { name: "Writing" })).toBeVisible();
  await expect(timeline.getByText("from another channel")).toHaveCount(0);
  await expect(timeline.getByText("from nobody")).toHaveCount(0);
  streamBlock("reply-live-1", { append: ", as it was.\n\nSecond paragraph." });
  await expect(row).toContainText("Second paragraph.");

  // The streaming and persistent editor surfaces own different paragraph nodes.
  // The row must survive, with both paragraphs rendered throughout the handoff.
  const handoff = await row.evaluateHandle((element) => {
    const first = element.querySelector("p");
    if (!first) throw new Error("Missing streaming paragraph");
    const failures = new Set<string>();
    const check = () => {
      if (!element.isConnected) failures.add("row removed");
      if (element.classList.contains("app-block-arrive")) failures.add("arrival replayed");
      if (!element.querySelector('[data-coeditable-block="true"]') && first !== element.querySelector("p")) {
        failures.add("streaming paragraph remounted");
      }
      if (!element.textContent?.includes("The answer is forty-two, as it was.") ||
          !element.textContent.includes("Second paragraph.")) failures.add("reply text missing");
    };
    const observer = new MutationObserver(check);
    observer.observe(element, { childList: true, subtree: true, characterData: true, attributes: true });
    return () => {
      check();
      observer.disconnect();
      return [...failures];
    };
  });
  live({ segmentId: "segment-3", state: "thinking" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toBeVisible();
  await expect(row).toContainText("The answer is forty-two, as it was.");
  send({ type: "channel_message_received", message: {
    messageId: "reply-live-1", channelId: E2E_CHANNEL.id, sequence: 41, entityVersion: 1,
    body: "The answer is **forty-two**, as it was.\n\nSecond paragraph.",
    sentAt: new Date().toISOString(), reactions: [], annotations: [], attachments: [],
    from: agentFrom,
  } });
  await expect(row.getByRole("status", { name: "Writing" })).toHaveCount(0);
  await expect(timeline.getByText("The answer is forty-two, as it was.")).toHaveCount(1);
  await expect(row.locator('[data-coeditable-block="true"]')).toBeVisible();
  await expect(row.locator("strong")).toHaveText("forty-two");
  await expect(row.locator("p").filter({ hasText: "Second paragraph." })).toBeVisible();
  expect(await handoff.evaluate((finish) => finish())).toEqual([]);
  await handoff.dispose();

  // An aborted stream disappears.
  streamBlock("reply-live-2", { append: "Half a thought" });
  await expect(timeline.getByText("Half a thought")).toBeVisible();
  streamBlock("reply-live-2", { abandoned: true });
  await expect(timeline.getByText("Half a thought")).toHaveCount(0);

  // Idle: the work row says nothing more.
  live({ segmentId: "segment-5", state: "thinking" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toBeVisible();
  live({ segmentId: "segment-5", state: "idle" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toHaveCount(0);
});

test("clicking an AI block while streaming in place or during persisted handoff never blanks its text", async ({ page }) => {
  const space = workingAgentsSpace(1, "live");
  const agent = space.agents[0]!;
  const instanceId = agent.instances[0]!.id;
  const agentFrom = {
    kind: "agent" as const,
    label: agent.name,
    userId: "e2e-user",
    email: agent.email,
    identityId: agent.id,
    instanceId,
    channelInstanceId: "1",
    instanceLabel: agent.instances[0]!.label,
  };
  const baseHistory = channelHistory(2, "stream-click", (row) => (
    row === 1 ? "Earlier human context." : "Initial short draft."
  ));
  const history = [
    { ...baseHistory[0]!, messageId: "human-block-0" },
    {
      ...baseHistory[1]!,
      messageId: "agent-block-1",
      entityVersion: 1,
      from: agentFrom,
    },
  ];

  const send = await openWorkingAgentsSpace(page, space, history, "Initial short draft.", {
    fixtures: async () => {
      await fixtureRule(page, {
        id: "agent-block-yjs-ticket",
        pattern: new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/blocks/agent-block-1/yjs$`, "u"),
        method: "POST",
        responder: { status: 404, json: { error: "not_needed_in_test" } },
      });
      await fixtureRule(page, {
        id: "agent-block-patch",
        pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/agent-block-1`,
        method: "PATCH",
        responder: {
          kind: "json",
          json: {
            message: {
              ...history[1],
              body: "Unexpected patch",
              entityVersion: 3,
            },
          },
        },
      });
      await fixtureRule(page, {
        id: "new-block-patch",
        pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/agent-new-2`,
        method: "PATCH",
        responder: {
          kind: "json",
          json: {
            message: {
              ...history[1],
              messageId: "agent-new-2",
              body: "Unexpected patch",
              entityVersion: 2,
            },
          },
        },
      });
    },
  });

  const agentRow = page.locator('[data-timeline-row-id="message:agent-block-1"]');
  const humanRow = page.locator('[data-timeline-row-id="message:human-block-0"]');

  // 1. AI begins streaming an in-place edit (`entityVersion: 1, status: "streaming"`) over `agent-block-1`.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "agent-block-1",
    entityVersion: 1,
    liveRev: 1,
    status: "streaming",
    body: "Streaming live paragraph one. ",
  });
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "agent-block-1",
    entityVersion: 1,
    liveRev: 2,
    status: "streaming",
    baseLiveRev: 1,
    append: "Streaming live paragraph two.",
  });
  await expect(agentRow).toContainText("Streaming live paragraph one. Streaming live paragraph two.");
  await expect(agentRow.locator('[data-coeditable-block="true"]')).toHaveCount(0);

  // Clicking the streaming AI block repeatedly MUST NOT open edit mode, blank/revert text, or prewarm CRDT.
  await agentRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  await expect(agentRow.locator('[data-live-block-editor="edit"]')).toHaveCount(0);
  await expect(agentRow).toContainText("Streaming live paragraph one. Streaming live paragraph two.");
  await expect(agentRow).not.toContainText("Initial short draft.");

  await agentRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  await expect(agentRow.locator('[data-live-block-editor="edit"]')).toHaveCount(0);
  await expect(agentRow).toContainText("Streaming live paragraph one. Streaming live paragraph two.");
  expect((await fixtureRequestBodies(page, "agent-block-yjs-ticket")).length).toBe(0);

  // Subsequent streaming deltas continue appending smoothly without interruption.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "agent-block-1",
    entityVersion: 1,
    liveRev: 3,
    status: "streaming",
    baseLiveRev: 2,
    append: " Still typing smoothly.",
  });
  await expect(agentRow).toContainText("Streaming live paragraph one. Streaming live paragraph two. Still typing smoothly.");

  // 2. AI closes its stream -> persisted `(2, 0)` arrives ahead of `channel_message_updated` (history still has v1).
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "agent-block-1",
    entityVersion: 2,
    liveRev: 0,
    status: "persisted",
    body: "Streaming live paragraph one. Streaming live paragraph two. Still typing smoothly.",
  });
  // Once smooth reveal finishes, the block becomes co-editable with the persisted v2 body (never stale v1).
  await expect(agentRow.locator('[data-coeditable-block="true"]')).toHaveCount(1);
  await agentRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  const editSurface = agentRow.locator('[data-live-block-editor="edit"]');
  await expect(editSurface).toBeVisible();
  await expect(editSurface).toBeFocused();
  await expect(editSurface).toContainText("Streaming live paragraph one. Streaming live paragraph two. Still typing smoothly.");
  await expect(editSurface).not.toContainText("Initial short draft.");

  // Clicking away without editing sends zero spurious PATCHes and preserves v2 display text.
  await humanRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  await expect(humanRow.locator('[data-live-block-editor="edit"]')).toBeFocused();
  await expect(editSurface).not.toBeFocused();
  await expect(editSurface).not.toHaveAttribute("data-live-block-focused", "true");
  await expect(agentRow).toContainText("Streaming live paragraph one. Streaming live paragraph two. Still typing smoothly.");
  expect((await fixtureRequestBodies(page, "agent-block-patch")).length).toBe(0);

  // 3. Brand-new AI block persisted `(1, 0)` ahead of `channel_message_received` (provisional `message.body === ""`):
  // clicking after drain opens the persisted text (never empty) and blurs cleanly without spurious PATCHes.
  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "agent-new-2",
    entityVersion: 0,
    liveRev: 1,
    status: "streaming",
    body: "Brand new AI reply.",
    from: agentFrom,
  });
  const newRow = page.locator('[data-timeline-row-id="message:agent-new-2"]');
  await expect(newRow).toContainText("Brand new AI reply.");
  // The timeline knows the reply before Virtuoso mounts it. A visible first
  // line must not also leave a "recent activity below" jump target.
  await expect(newRow).toBeInViewport();
  await expect(page.locator(`[data-offscreen-actor="agent:${instanceId}"]`)).toHaveCount(0, { timeout: 1_500 });
  await newRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  await expect(newRow.locator('[data-live-block-editor="edit"]')).toHaveCount(0);
  await expect(newRow).toContainText("Brand new AI reply.");

  send({
    type: "channel_block_state",
    channelId: E2E_CHANNEL.id,
    blockId: "agent-new-2",
    entityVersion: 1,
    liveRev: 0,
    status: "persisted",
    body: "Brand new AI reply.",
  });
  await expect(newRow.locator('[data-coeditable-block="true"]')).toHaveCount(1);
  await newRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  const newEditSurface = newRow.locator('[data-live-block-editor="edit"]');
  await expect(newEditSurface).toBeVisible();
  await expect(newEditSurface).toBeFocused();
  await expect(newEditSurface).toContainText("Brand new AI reply.");
  await humanRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
  await expect(humanRow.locator('[data-live-block-editor="edit"]')).toBeFocused();
  await expect(newEditSurface).not.toBeFocused();
  await expect(newEditSurface).not.toHaveAttribute("data-live-block-focused", "true");
  await expect(newRow).toContainText("Brand new AI reply.");
  expect((await fixtureRequestBodies(page, "new-block-patch")).length).toBe(0);
});
