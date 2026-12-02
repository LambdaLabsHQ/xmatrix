import { expect, test } from "./fixtures";
import {
  codexInstanceRecord,
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  fixtureJson,
  installWorkspaceStubs,
  openGeneralChannelWithHistory,
  routeHumanSocket,
} from "./workspace-fixtures";

const DOCUMENT_SAMPLE_BODY = [
  "# Channel Document Parity",
  "",
  "Paragraph with inline `page-document.css` code and a link.",
  "",
  "## Headings and Rhythm",
  "",
  "### Paper Table",
  "",
  "| Surface | Rule |",
  "| --- | --- |",
  "| Heading | Clear document scale |",
  "| Table | Hairline rows without grid boxes |",
  "",
  "---",
  "",
  "- [x] Align headings with Pages",
  "- [ ] Keep mobile table scrolling intact",
].join("\n");

test("channel markdown aligns headings, paper tables, inline code, rules and checkboxes with Pages", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const channel = {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: E2E_NOW,
  };
  const history = [{
    messageId: "message-document-parity",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: DOCUMENT_SAMPLE_BODY,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }];

  await openGeneralChannelWithHistory(page, channel, history);
  const prose = page.locator(".app-message-row .rich-message").first();
  await expect(prose.getByRole("heading", { level: 1, name: "Channel Document Parity" })).toBeVisible();

  const typography = await prose.evaluate((root) => {
    const size = (selector: string) => Number.parseFloat(getComputedStyle(root.querySelector(selector)!).fontSize);
    const th = getComputedStyle(root.querySelector("th")!);
    const firstTd = getComputedStyle(root.querySelector("tbody tr:first-child td")!);
    const lastTd = getComputedStyle(root.querySelector("tbody tr:last-child td")!);
    const inlineCode = getComputedStyle(root.querySelector("p code")!);
    const hr = getComputedStyle(root.querySelector("hr")!);
    const taskItem = getComputedStyle(root.querySelector("li.task-list-item") ?? root.querySelector("li:has(input[type='checkbox'])")!);
    const checkbox = getComputedStyle(root.querySelector('[data-task-checkbox="checked"]')!);
    return {
      h1: size("h1"),
      h2: size("h2"),
      h3: size("h3"),
      body: size("p"),
      thBorderLeft: th.borderLeftWidth,
      thBorderTop: th.borderTopWidth,
      thBorderBottom: Number.parseFloat(th.borderBottomWidth),
      thBg: th.backgroundColor,
      firstTdBorderLeft: firstTd.borderLeftWidth,
      firstTdBorderBottom: Number.parseFloat(firstTd.borderBottomWidth),
      lastTdBorderBottom: Number.parseFloat(lastTd.borderBottomWidth),
      inlineCodeBorderTop: inlineCode.borderTopWidth,
      hrBorderTop: Number.parseFloat(hr.borderTopWidth),
      taskListStyleType: taskItem.listStyleType,
      checkboxRadius: Number.parseFloat(checkbox.borderTopLeftRadius),
    };
  });

  // Document heading hierarchy: h1 (1.75em) > h2 (1.35em) > h3 (1.12em) > body (15px).
  expect(typography.h1).toBeGreaterThan(typography.h2 + 4);
  expect(typography.h2).toBeGreaterThan(typography.h3 + 2);
  expect(typography.h3).toBeGreaterThan(typography.body + 1);

  // Paper table: hairline horizontal dividers only, no boxed vertical/outer borders or grey header fill.
  expect(typography.thBorderLeft).toBe("0px");
  expect(typography.thBorderTop).toBe("0px");
  expect(typography.thBorderBottom).toBeGreaterThan(0);
  expect(typography.thBg).toBe("rgba(0, 0, 0, 0)");
  expect(typography.firstTdBorderLeft).toBe("0px");
  expect(typography.firstTdBorderBottom).toBeGreaterThan(0);
  expect(typography.lastTdBorderBottom).toBe(0);

  // Borderless inline code, visible horizontal rule, custom paper checkbox without a bullet dot.
  expect(typography.inlineCodeBorderTop).toBe("0px");
  expect(typography.hrBorderTop).toBeGreaterThan(0);
  expect(typography.taskListStyleType).toBe("none");
  expect(typography.checkboxRadius).toBeGreaterThan(0);
  expect(typography.checkboxRadius).toBeLessThan(8);
});

test("interrupted @mention keeps prose quiet and exposes interrupt status in hover title and receipt", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const busy = { ...codexInstanceRecord(E2E_CHANNEL.id), status: "busy" as const };
  const socket = await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
  });
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{
      ...E2E_CHANNEL,
      messageCount: 1,
      historyHeadSequence: 1,
      memberReadSequences: {},
      instanceRecords: [busy],
    }],
  });
  await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{
      messageId: "message-quiet-interrupt",
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: "@codex:1 switch direction",
      sentAt: E2E_NOW,
      from: E2E_USER_SENDER,
    }],
    hasMore: false,
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const sentChip = page.locator(".app-message-timeline .app-mention-chip").first();
  await expect(sentChip).toBeVisible();
  await expect.poll(socket.connections).toBeGreaterThan(0);

  socket.send({
    type: "observable_event",
    event: {
      id: "evt-quiet-interrupt",
      type: "channel_message_interactions_updated",
      channelId: E2E_CHANNEL.id,
      ts: E2E_NOW,
      metadata: {
        messageId: "message-quiet-interrupt",
        annotationId: "xmatrix.command-result:message-quiet-interrupt:interrupt",
        payload: {
          interrupts: [{ instanceId: busy.id, agentName: "codex", channelInstanceId: "1", at: E2E_NOW }],
        },
      },
    },
  });

  await expect(sentChip).toHaveAttribute("data-interrupted", "true");
  await expect(sentChip).not.toContainText("Interrupted");
  await expect(sentChip).toHaveAttribute("title", /Interrupted/u);
  await sentChip.getByRole("button", { name: "codex:1: Unread", exact: true }).click();
  await expect(page.getByTestId("mention-read-receipt")).toContainText("Interrupted current turn");
});
