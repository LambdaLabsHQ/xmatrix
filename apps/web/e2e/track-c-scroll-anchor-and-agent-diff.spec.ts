import { defaultMessagePosition } from "@xmatrix/protocol";
import { expect, test } from "./fixtures";
import { fixtureJson, fixtureRequestBodies, fixtureRule } from "./in-page-api-fixtures";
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
  for (let step = 0; step < 40; step += 1) {
    const inView = (await row40.count()) > 0 && await row40.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 140 && r.bottom <= window.innerHeight - 240;
    }).catch(() => false);
    if (inView) break;
    await page.mouse.wheel(0, -480);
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
        body: tallWave1(seq),
        editedAt: new Date(Date.parse(E2E_NOW) + 900_000 + seq * 1_000).toISOString(),
        editedBy: AGENT_EDITOR,
      },
    });
  }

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
        body: `${tallWave1(seq)}\n\n${Array.from({ length: 6 }, (_, line) => `Follow-up paragraph ${line + 1} appended live to block #${seq}.`).join("\n\n")}`,
        editedAt: new Date(Date.parse(E2E_NOW) + 960_000 + seq * 1_000).toISOString(),
        editedBy: AGENT_EDITOR,
      },
    });
  }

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

test("agent-edited human block shows restrained paper inline diff and one-click undo while normal blocks have zero noise", async ({ page }) => {
  const originalHumanText = "Ship Track C today and verify scroll lock manually.";
  const agentRevisedText = "Ship Track C with <= 1px scroll anchor compensation and one-click undo.";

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
      sentAt: new Date(Date.parse(E2E_NOW) + 180_000).toISOString(),
      editedAt: new Date(Date.parse(E2E_NOW) + 210_000).toISOString(),
      editedBy: AGENT_EDITOR,
      reactions: [],
      annotations: [],
      attachments: [],
      from: E2E_USER_SENDER,
    },
  ];

  const channel = makeChannelSnapshot("track-c-agent-diff", messages);

  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "track-c-diff-history", `**/api/xmatrix/channels/${channel.id}/history**`, {
    hasMore: false,
    messages,
  });
  await fixtureJson(
    page,
    "track-c-block-revisions",
    `**/api/xmatrix/channels/${channel.id}/messages/m-human-agent-edited/revisions**`,
    {
      blockId: "m-human-agent-edited",
      channelId: channel.id,
      homeContainerId: channel.id,
      currentVersion: 2,
      recalledAt: null,
      revisions: [
        {
          revision: 2,
          kind: "edit",
          basedOnRevision: 1,
          authors: [{ kind: "agent", id: "agent:claude", label: "claude:1" }],
          body: agentRevisedText,
          createdAt: new Date(Date.parse(E2E_NOW) + 210_000).toISOString(),
          updatedAt: new Date(Date.parse(E2E_NOW) + 210_000).toISOString(),
        },
        {
          revision: 1,
          kind: "create",
          basedOnRevision: null,
          authors: [{ kind: "user", id: "e2e-user", label: E2E_USER_SENDER.label }],
          body: originalHumanText,
          createdAt: new Date(Date.parse(E2E_NOW) + 180_000).toISOString(),
          updatedAt: new Date(Date.parse(E2E_NOW) + 180_000).toISOString(),
        },
      ],
    },
  );
  await fixtureRule(page, {
    id: "track-c-block-undo",
    pattern: `**/api/xmatrix/channels/${channel.id}/messages/m-human-agent-edited/undo`,
    method: "POST",
    responder: {
      kind: "json",
      json: {
        ok: true,
        entityVersion: 3,
        restoredFromRevision: 1,
        message: {
          ...messages[3]!,
          body: originalHumanText,
          editedAt: new Date(Date.parse(E2E_NOW) + 240_000).toISOString(),
          editedBy: E2E_USER_SENDER,
        },
      },
    },
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen");
  await conversationOpened(page);

  // Zero visual noise on normal human, human-self-edited, and agent-own-edited blocks.
  await expect(page.locator('[id="message:m-human-normal"] [data-testid="agent-block-edit-whisper"]')).toHaveCount(0);
  await expect(page.locator('[id="message:m-human-self-edited"] [data-testid="agent-block-edit-whisper"]')).toHaveCount(0);
  await expect(page.locator('[id="message:m-agent-own-edited"] [data-testid="agent-block-edit-whisper"]')).toHaveCount(0);

  // Restrained paper whisper appears ONLY on the human block edited in place by an Agent.
  const targetRow = page.locator('[id="message:m-human-agent-edited"]');
  const whisper = targetRow.getByTestId("agent-block-edit-whisper");
  await expect(whisper).toBeVisible();
  await expect(whisper).toContainText("Edited by claude:1");

  // Expand inline paper diff and verify pure-paper <del> / <ins> rendering.
  await whisper.locator('[data-action="toggle-agent-edit-diff"]').click();
  const diffBox = targetRow.getByTestId("agent-block-edit-diff");
  await expect(diffBox).toBeVisible();
  await expect(diffBox).toContainText("v1 → v2");
  await expect(diffBox.locator("del").first()).toBeVisible();
  await expect(diffBox.locator("ins").first()).toBeVisible();

  if (process.env.TRACK_C_SCREENSHOT_PATH) {
    await page.screenshot({ path: process.env.TRACK_C_SCREENSHOT_PATH, fullPage: false });
  }

  // One-click Undo restores the original human text and clears the agent-edit whisper.
  await whisper.locator('[data-action="undo-agent-edit"]').click();
  await expect(targetRow).toContainText(originalHumanText);
  await expect(targetRow.getByTestId("agent-block-edit-whisper")).toHaveCount(0);

  const undoBodies = await fixtureRequestBodies(page, "track-c-block-undo");
  expect(undoBodies).toEqual([{ targetRevision: 1, expectedEntityVersion: 2 }]);
});
