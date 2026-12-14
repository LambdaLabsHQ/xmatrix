import { defaultMessagePosition } from "@xmatrix/protocol";
import { expect, test } from "./fixtures";
import { fixtureJson } from "./in-page-api-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

test.use({ ...E2E_DESKTOP_CONTEXT, viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });

const AGENT_EDITOR = {
  kind: "agent" as const,
  identityId: "agent:claude",
  agentId: "agent:claude",
  agentName: "claude",
  label: "claude:1",
  instanceId: "inst-claude-1",
  channelInstanceId: "1",
  instanceLabel: "claude:1",
  userId: "e2e-user",
  email: "",
};

function makeNumberedMessages(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const seq = idx + 1;
    return {
      messageId: `m-${seq}`,
      channelId: E2E_CHANNEL.id,
      sequence: seq,
      entityVersion: 1,
      position: defaultMessagePosition(seq),
      body: `Block #${seq}: steady reading paragraph for scroll anchor verification.`,
      sentAt: new Date(Date.parse(E2E_NOW) + seq * 10_000).toISOString(),
      reactions: [],
      annotations: [],
      attachments: [],
      from: seq % 2 === 0 ? AGENT_EDITOR : E2E_USER_SENDER,
    };
  });
}

function makeChannelSnapshot(name: string, messages: readonly { sentAt: string }[]) {
  return {
    ...E2E_CHANNEL,
    name,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: messages.at(-1)!.sentAt,
  };
}

test("multiple blocks growing simultaneously above the viewport keep the reader's block within <= 1px drift", async ({ page }) => {
  const messages = makeNumberedMessages(60);
  const channel = makeChannelSnapshot("track-c-scroll-anchor", messages);

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  const humanSocket = await routeHumanSocket(page, () => {});
  const pushLive = (frame: unknown) => humanSocket.send(frame);
  await fixtureJson(page, "track-c-scroll-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages,
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await conversationOpened(page);

  const timeline = page.locator(".app-message-timeline");
  const row40 = page.locator('[id="message:m-40"]');
  await timeline.hover();

  // Scroll upward away from the tail until block #40 sits comfortably in mid-viewport.
  // Keep each wheel step smaller than the target band (height - 380 = 480px) so compact
  // document rows cannot overshoot the band in a single step.
  for (let step = 0; step < 60; step += 1) {
    const inView = (await row40.count()) > 0 && await row40.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 140 && r.bottom <= window.innerHeight - 240;
    }).catch(() => false);
    if (inView) break;
    await page.mouse.wheel(0, -220);
    await page.waitForTimeout(45);
  }
  await expect(row40).toBeVisible();
  await expect(page.getByTestId("timeline-jump-to-tail")).toBeVisible();

  // Let scroll & virtualizer settle, then snapshot exact pixel position of block #40
  // and identify three mounted rows strictly ABOVE the viewport top edge.
  await page.waitForTimeout(250);
  const baselineTop = await row40.evaluate((el) => el.getBoundingClientRect().top);
  const baselineScrollTop = await timeline.evaluate((el) => el.scrollTop);
  const aboveViewportSeqs = await timeline.evaluate((scroller) => {
    const rootTop = scroller.getBoundingClientRect().top;
    const seqs: number[] = [];
    for (const row of scroller.querySelectorAll<HTMLElement>("[id^='message:m-']")) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom <= rootTop - 2) {
        const seq = Number.parseInt(row.id.replace("message:m-", ""), 10);
        if (Number.isSafeInteger(seq)) seqs.push(seq);
      }
    }
    return seqs.slice(-4);
  });
  expect(aboveViewportSeqs.length).toBeGreaterThanOrEqual(3);

  // Wave 1: three blocks strictly ABOVE the viewport simultaneously grow into tall multi-paragraph blocks.
  const tallWave1 = (seq: number) =>
    [
      `Block #${seq} (live wave 1 expansion):`,
      "",
      ...Array.from({ length: 8 }, (_, line) => `- Live streaming detail ${line + 1} for block #${seq} that expands height above the reader's current viewport without moving what they are reading.`),
    ].join("\n");

  for (const seq of aboveViewportSeqs.slice(0, 3)) {
    const original = messages[seq - 1]!;
    pushLive({
      type: "channel_message_updated",
      channelId: channel.id,
      message: {
        ...original,
        entityVersion: 2,
        body: tallWave1(seq),
        editedAt: new Date(Date.parse(E2E_NOW) + 900_000 + seq * 1_000).toISOString(),
        editedBy: AGENT_EDITOR,
      },
    });
  }

  await expect(timeline.getByText(/live wave 1 expansion/)).toHaveCount(3);
  await page.waitForTimeout(300);
  const afterWave1Top = await row40.evaluate((el) => el.getBoundingClientRect().top);
  const afterWave1ScrollTop = await timeline.evaluate((el) => el.scrollTop);
  expect(afterWave1ScrollTop).toBeGreaterThan(baselineScrollTop + 200);
  expect(Math.abs(afterWave1Top - baselineTop)).toBeLessThanOrEqual(1);

  // Wave 2: two blocks strictly above the viewport grow again (simulating continued multi-agent streaming).
  for (const seq of aboveViewportSeqs.slice(1, 3)) {
    const original = messages[seq - 1]!;
    pushLive({
      type: "channel_message_updated",
      channelId: channel.id,
      message: {
        ...original,
        entityVersion: 3,
        body: `${tallWave1(seq)}\n\n${Array.from({ length: 6 }, (_, line) => `Follow-up paragraph ${line + 1} appended live to block #${seq}.`).join("\n\n")}`,
        editedAt: new Date(Date.parse(E2E_NOW) + 960_000 + seq * 1_000).toISOString(),
        editedBy: AGENT_EDITOR,
      },
    });
  }

  await expect(timeline.getByText(/Follow-up paragraph 6/)).toHaveCount(2);
  await page.waitForTimeout(300);
  const afterWave2Top = await row40.evaluate((el) => el.getBoundingClientRect().top);
  const afterWave2ScrollTop = await timeline.evaluate((el) => el.scrollTop);
  expect(afterWave2ScrollTop).toBeGreaterThan(afterWave1ScrollTop + 80);
  expect(Math.abs(afterWave2Top - baselineTop)).toBeLessThanOrEqual(1);

  // Intentional user scroll afterward still moves smoothly without snapping back.
  await timeline.hover();
  await page.mouse.wheel(0, 220);
  await page.waitForTimeout(200);
  const afterUserScrollTop = await row40.evaluate((el) => el.getBoundingClientRect().top);
  expect(afterUserScrollTop).toBeLessThan(afterWave2Top - 80);
});

test("edited human and agent blocks render no edit-diff whisper, View diff, or Undo buttons", async ({ page }) => {
  const agentRevisedText = "Ship Track C with <= 1px scroll anchor compensation.";
  const humanRevisedAgentText = "Agent summary refined in place by human.";

  const messages = [
    {
      messageId: "m-human-normal",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      position: defaultMessagePosition(1),
      body: "Normal unedited human paragraph.",
      sentAt: E2E_NOW,
      reactions: [],
      annotations: [],
      attachments: [],
      from: E2E_USER_SENDER,
    },
    {
      messageId: "m-human-self-edited",
      channelId: E2E_CHANNEL.id,
      sequence: 2,
      position: defaultMessagePosition(2),
      body: "Human block edited by the human themselves.",
      previousBody: "Human block before edit.",
      sentAt: new Date(Date.parse(E2E_NOW) + 60_000).toISOString(),
      editedAt: new Date(Date.parse(E2E_NOW) + 90_000).toISOString(),
      editedBy: E2E_USER_SENDER,
      reactions: [],
      annotations: [],
      attachments: [],
      from: E2E_USER_SENDER,
    },
    {
      messageId: "m-agent-own-edited",
      channelId: E2E_CHANNEL.id,
      sequence: 3,
      position: defaultMessagePosition(3),
      body: "Agent block edited by the agent.",
      previousBody: "Agent block before edit.",
      sentAt: new Date(Date.parse(E2E_NOW) + 120_000).toISOString(),
      editedAt: new Date(Date.parse(E2E_NOW) + 150_000).toISOString(),
      editedBy: AGENT_EDITOR,
      reactions: [],
      annotations: [],
      attachments: [],
      from: AGENT_EDITOR,
    },
    {
      messageId: "m-human-agent-edited",
      channelId: E2E_CHANNEL.id,
      sequence: 4,
      position: defaultMessagePosition(4),
      body: agentRevisedText,
      previousBody: "Ship Track C today and verify scroll lock manually.",
      sentAt: new Date(Date.parse(E2E_NOW) + 180_000).toISOString(),
      editedAt: new Date(Date.parse(E2E_NOW) + 210_000).toISOString(),
      editedBy: AGENT_EDITOR,
      reactions: [],
      annotations: [],
      attachments: [],
      from: E2E_USER_SENDER,
    },
    {
      messageId: "m-agent-human-edited",
      channelId: E2E_CHANNEL.id,
      sequence: 5,
      position: defaultMessagePosition(5),
      body: humanRevisedAgentText,
      previousBody: "Agent summary.",
      sentAt: new Date(Date.parse(E2E_NOW) + 240_000).toISOString(),
      editedAt: new Date(Date.parse(E2E_NOW) + 270_000).toISOString(),
      editedBy: E2E_USER_SENDER,
      reactions: [],
      annotations: [],
      attachments: [],
      from: AGENT_EDITOR,
    },
  ];

  const channel = makeChannelSnapshot("track-c-agent-diff", messages);

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "track-c-diff-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages,
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await conversationOpened(page);

  await expect(page.locator('[id="message:m-human-agent-edited"]')).toContainText(agentRevisedText);
  await expect(page.locator('[id="message:m-agent-human-edited"]')).toContainText(humanRevisedAgentText);

  await expect(page.getByTestId("agent-block-edit-whisper")).toHaveCount(0);
  await expect(page.getByTestId("agent-block-edit-diff")).toHaveCount(0);
  await expect(page.locator('[data-action="toggle-agent-edit-diff"]')).toHaveCount(0);
  await expect(page.locator('[data-action="undo-agent-edit"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "View diff" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});
