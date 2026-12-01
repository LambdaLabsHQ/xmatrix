import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { E2E_CHANNEL, routeHumanSocket, type HumanSocketFrame } from "./workspace-fixtures";

test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 800, width: 1280 } });

type ClientFrame = HumanSocketFrame & { device?: { capabilities?: string[] } };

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
  await expect.poll(() => sent.some((frame) => frame.type === "user_watch_channel_live" && frame.channelId === E2E_CHANNEL.id),
    { message: "the open Channel has a live Instance, so its watch is asked for" }).toBe(true);
  const types = sent.map((frame) => `${frame.type}:${frame.channelId ?? ""}`);
  expect(types.indexOf(`user_focus_channel:${E2E_CHANNEL.id}`)).toBeGreaterThanOrEqual(0);
  expect(types.indexOf(`user_watch_channel_live:${E2E_CHANNEL.id}`)).toBeGreaterThan(types.indexOf(`user_focus_channel:${E2E_CHANNEL.id}`));

  let seq = 0;
  const live = (fields: Record<string, unknown>) => send({
    type: "instance_live", instanceId, channelId: E2E_CHANNEL.id, seq: ++seq, segmentId: "segment-1", state: "writing", ...fields,
  });
  const timeline = page.locator(".app-message-timeline");

  // The work row says what the Instance is doing now, styled on the same headerless pill and ruled steps as finished work.
  live({ state: "thinking" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toBeVisible();
  live({ state: "tool", toolName: "Bash", toolDetail: "pnpm test" });
  const liveFold = timeline.locator(".app-work-fold");
  await expect(liveFold).toHaveCount(1);
  const liveHead = liveFold.locator(".app-work-fold-head");
  await expect(liveHead).toContainText(space.agents[0]!.instances[0]!.label);
  await expect(liveHead).toContainText(/working \d+s · 1 action/u);
  await expect(timeline.getByRole("status", { name: "Bash · pnpm test", exact: true })).toBeVisible();
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toHaveCount(0);
  const livePillStyle = await liveHead.evaluate((node) => {
    const s = getComputedStyle(node);
    return { bg: s.backgroundColor, radius: Number.parseFloat(s.borderRadius), fontSize: Number.parseFloat(s.fontSize) };
  });
  expect(livePillStyle.bg).not.toBe("rgba(0, 0, 0, 0)");
  expect(livePillStyle.radius).toBeGreaterThanOrEqual(999);
  expect(livePillStyle.fontSize).toBeLessThanOrEqual(12.5);
  await expect(liveFold.locator(".app-work-fold-tool")).toHaveCount(0);
  live({ state: "tool", toolName: "Read", toolDetail: "live-work-mark.tsx" });
  await expect(liveHead).toContainText(/working \d+s · 2 actions/u);
  live({ state: "thinking" });
  await expect(liveHead).toContainText(/working \d+s · 2 actions/u);
  await liveHead.click();
  await expect(liveFold.locator("[data-work-summary]")).toHaveText("Bash · Read");
  await expect(liveFold.locator(".app-work-fold-tool").first()).toHaveText("Bash");
  await expect(liveFold.getByText("pnpm test")).toHaveCount(1);
  await expect(liveFold.getByText("live-work-mark.tsx")).toHaveCount(1);
  await expect(liveFold.getByText("Thinking…")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("live-work-fold.png"), fullPage: false });
  await liveHead.click();
  await expect(liveFold.locator(".app-work-fold-tool")).toHaveCount(0);

  // Text that stays local to the Run is never a row.
  live({ append: "private scratch text" });
  await expect(timeline.getByRole("status", { name: "Writing", exact: true })).toBeVisible();
  await expect(timeline.getByText("private scratch text")).toHaveCount(0);

  // A frame for another Channel, or from an Instance this Channel does not hold, draws nothing.
  send({ type: "instance_live", instanceId, channelId: "channel-elsewhere", seq: 1, segmentId: "x", state: "writing",
    replyMessageId: "reply-elsewhere", append: "from another channel" });
  send({ type: "instance_live", instanceId: "instance-unknown", channelId: E2E_CHANNEL.id, seq: 1, segmentId: "x",
    state: "writing", replyMessageId: "reply-unknown", append: "from nobody" });

  // A marked reply is a row from its first words, drawn as Markdown, and marked as still being written.
  live({ segmentId: "segment-2", replyMessageId: "reply-live-1", append: "The answer is **for" });
  live({ segmentId: "segment-2", replyMessageId: "reply-live-1", append: "ty-two**" });
  const row = page.locator('[data-timeline-row-id="message:reply-live-1"]');
  await expect(row).toContainText("The answer is forty-two");
  await expect(row.locator("strong")).toHaveText("forty-two");
  await expect(row.getByRole("status", { name: "Writing" })).toBeVisible();
  await expect(timeline.getByText("from another channel")).toHaveCount(0);
  await expect(timeline.getByText("from nobody")).toHaveCount(0);
  live({ segmentId: "segment-2", replyMessageId: "reply-live-1", append: ", as it was." });
  await expect(row).toContainText("The answer is forty-two, as it was.");

  // The Instance moves on before its message lands; the row stays. Then the message takes its place:
  // the same element, once, no longer marked.
  await row.evaluate((element) => { (element as HTMLElement & { watched?: boolean }).watched = true; });
  live({ segmentId: "segment-3", state: "thinking" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toBeVisible();
  await expect(row).toContainText("The answer is forty-two, as it was.");
  const agent = space.agents[0]!;
  send({ type: "channel_message_received", message: {
    messageId: "reply-live-1", channelId: E2E_CHANNEL.id, sequence: 41, body: "The answer is **forty-two**, as it was.",
    sentAt: new Date().toISOString(), reactions: [], annotations: [], attachments: [],
    from: { kind: "agent", label: agent.name, userId: "e2e-user", email: agent.email, identityId: agent.id,
      instanceId, channelInstanceId: "1", instanceLabel: agent.instances[0]!.label },
  } });
  await expect(row.getByRole("status", { name: "Writing" })).toHaveCount(0);
  await expect(timeline.getByText("The answer is forty-two, as it was.")).toHaveCount(1);
  expect(await row.evaluate((element) => (element as HTMLElement & { watched?: boolean }).watched)).toBe(true);

  // A reply given up disappears.
  live({ segmentId: "segment-4", replyMessageId: "reply-live-2", append: "Half a thought" });
  await expect(timeline.getByText("Half a thought")).toBeVisible();
  live({ segmentId: "segment-4", replyMessageId: "reply-live-2", replyAbandoned: true });
  await expect(timeline.getByText("Half a thought")).toHaveCount(0);

  // Idle: the work row says nothing more.
  live({ segmentId: "segment-5", state: "thinking" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toBeVisible();
  live({ segmentId: "segment-5", state: "idle" });
  await expect(timeline.getByRole("status", { name: "Thinking", exact: true })).toHaveCount(0);
});
