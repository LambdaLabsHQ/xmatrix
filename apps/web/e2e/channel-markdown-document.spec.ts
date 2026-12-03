import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  closeChannelDetails,
  codexInstanceRecord,
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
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

async function openEditedDocumentChannel(page: Page, messageId: string) {
  const editedAt = new Date(Date.parse(E2E_NOW) + 5 * 60_000).toISOString();
  await openGeneralChannelWithHistory(
    page,
    { ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, updatedAt: editedAt },
    [{
      messageId,
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: DOCUMENT_SAMPLE_BODY,
      sentAt: E2E_NOW,
      editedAt,
      from: E2E_USER_SENDER,
    }],
  );
  const timeline = page.locator(".app-message-timeline");
  const row = timeline.locator(".app-message-row").first();
  return { timeline, row };
}

test.describe("desktop document channel layout", () => {
  test.use({ ...E2E_DESKTOP_CONTEXT, viewport: { width: 1440, height: 860 } });

  test("centers a 48rem reading column with document margin and moves edited timestamp into right-click provenance", async ({ page }) => {
    const { timeline, row } = await openEditedDocumentChannel(page, "message-centered-edited");
    const prose = row.locator(".rich-message").first();
    await expect(prose).toBeVisible();

    // Docked right details drawer is open by default on 1440px desktop; collapsing it centers the 48rem column symmetrically.
    await expect(page.locator('[data-details-drawer="docked"]')).toBeVisible();
    await closeChannelDetails(page);

    const tailTrigger = page.getByTestId("document-tail-trigger");
    await expect(tailTrigger).toBeVisible();
    await tailTrigger.click();
    const tailSlot = page.getByTestId("document-tail-slot");
    await expect(tailSlot).toBeVisible();

    // No inline "edited" noise line below prose; edited time opens from right-click provenance.
    await expect(row).not.toContainText(/edited/iu);

    const [timelineBox, rowBox, proseBox, tailBox, rowPadding] = await Promise.all([
      timeline.boundingBox(),
      row.boundingBox(),
      prose.boundingBox(),
      tailSlot.boundingBox(),
      row.evaluate((el) => {
        const style = getComputedStyle(el);
        return { pl: Number.parseFloat(style.paddingLeft), pr: Number.parseFloat(style.paddingRight) };
      }),
    ]);
    expect(rowPadding.pl).toBe(40);
    expect(rowPadding.pr).toBe(40);
    expect(proseBox!.width).toBeLessThanOrEqual(769);
    expect(proseBox!.width).toBeGreaterThanOrEqual(760);

    const leftGap = rowBox!.x - timelineBox!.x;
    const rightGap = (timelineBox!.x + timelineBox!.width) - (rowBox!.x + rowBox!.width);
    expect(leftGap).toBeGreaterThan(20);
    expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2);
    expect(Math.abs(tailBox!.x - rowBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(tailBox!.width - rowBox!.width)).toBeLessThanOrEqual(1);

    await prose.getByText("Paragraph with inline").click({ button: "right", position: { x: 24, y: 8 } });
    const provenance = page.getByTestId("block-context-menu").getByTestId("block-provenance");
    await expect(provenance).toBeVisible();
    await expect(provenance.getByTestId("block-edited-time")).toContainText(/edited/iu);
  });
});

test.describe("mobile 390 document channel", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("preserves mobile inset without horizontal overflow and keeps edited prose clean", async ({ page }) => {
    const { timeline, row } = await openEditedDocumentChannel(page, "message-mobile-edited");
    await expect(row).toBeVisible();
    await expect(row).not.toContainText(/edited/iu);

    const overflow = await timeline.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await row.getByText("Paragraph with inline").tap();
    await expect(row.getByTestId("mobile-block-provenance")).toHaveCount(0);
    await expect(row.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
  });
});
