import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  codexInstanceRecord,
  conversationOpened,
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
  "- [ ] **Step 1**: keep `page-document.css` and `workspace-shell-formatters.tsx` inline inside task items",
].join("\n");

async function openSingleMessageChannel(page: Page, messageId: string, body: string) {
  await page.setViewportSize({ width: 1280, height: 860 });
  const channel = {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: E2E_NOW,
  };
  await openGeneralChannelWithHistory(page, channel, [{
    messageId,
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }]);
}

test("channel markdown aligns headings, paper tables, inline code, rules and checkboxes with Pages", async ({ page }) => {
  await openSingleMessageChannel(page, "message-document-parity", DOCUMENT_SAMPLE_BODY);
  const prose = page.locator(".app-message-row .rich-message").first();
  await expect(prose.getByRole("heading", { level: 1, name: "Channel Document Parity" })).toBeVisible();

  // The opening tail is replaced by the virtual list. A detached node
  // returns empty computed styles even if its heading was just visible.
  await conversationOpened(page);
  const typography = await prose.evaluate((root) => {
    const size = (selector: string) => Number.parseFloat(getComputedStyle(root.querySelector(selector)!).fontSize);
    const th = getComputedStyle(root.querySelector("th")!);
    const firstTd = getComputedStyle(root.querySelector("tbody td")!);
    const lastTd = getComputedStyle(root.querySelector("tbody tr:last-child td")!);
    const inlineCode = getComputedStyle(root.querySelector("p code")!);
    const hr = getComputedStyle(root.querySelector("hr")!);
    const taskItem = getComputedStyle(root.querySelector("li.page-task") ?? root.querySelector("li:has(input[type='checkbox'])")!);
    const checkbox = getComputedStyle(root.querySelector('[data-task-checkbox="checked"]')!);
    const inlineTask = root.querySelectorAll("li.page-task")[1]!;
    const inlineStrong = inlineTask.querySelector("strong")!.getBoundingClientRect();
    const inlineTaskCode = inlineTask.querySelector("code")!.getBoundingClientRect();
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
      taskInlineTopDiff: Math.abs(inlineStrong.top - inlineTaskCode.top),
      taskStrongHeight: inlineStrong.height,
      taskCodeHeight: inlineTaskCode.height,
    };
  });

  // Document heading hierarchy: h1 (1.75em) > h2 (1.35em) > h3 (1.12em) > body (15px).
  expect(typography.h1).toBeGreaterThan(typography.h2 + 4);
  expect(typography.h2).toBeGreaterThan(typography.h3 + 2);
  expect(typography.h3).toBeGreaterThan(typography.body + 1);

  // Paper table: hairline horizontal dividers only, no boxed vertical/outer borders,
  // with subtle editorial header tint (~2.8% foreground wash).
  expect(typography.thBorderLeft).toBe("0px");
  expect(typography.thBorderTop).toBe("0px");
  expect(typography.thBorderBottom).toBeGreaterThan(0);
  expect(typography.thBg).not.toBe("rgb(128, 128, 128)");
  expect(typography.firstTdBorderLeft).toBe("0px");
  expect(typography.firstTdBorderBottom).toBeGreaterThan(0);
  expect(typography.lastTdBorderBottom).toBe(0);

  // Borderless inline code, visible horizontal rule, custom paper checkbox without a bullet dot,
  // and inline formatting inside a tight task list item stays in one flowing text block.
  expect(typography.inlineCodeBorderTop).toBe("0px");
  expect(typography.hrBorderTop).toBeGreaterThan(0);
  expect(typography.taskListStyleType).toBe("none");
  expect(typography.checkboxRadius).toBeGreaterThanOrEqual(4);
  expect(typography.taskInlineTopDiff).toBeLessThanOrEqual(6);
  expect(typography.taskStrongHeight).toBeLessThan(34);
  expect(typography.taskCodeHeight).toBeLessThan(34);
});

test("wide channel tables keep identical column layout and horizontal scrollport in view and edit mode", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 860 });
  const wideCell = "MapLibre GL + Cloudflare R2 自托管 Protomaps (.pmtiles) 与 Google Places + Gemini Search Grounding 替换高德底图与大陆 POI";
  const body = [
    "去高德依赖表：",
    "",
    "| 依赖项 | 涉及代码 / 设施 | 去高德后的处置 |",
    "| --- | --- | --- |",
    `| **1. Web 大陆底图** | \`amapAdapter.ts\` (2,244行)、\`amapScriptLoader.ts\`、上海 ECS \`amap.xaccelerator.cn\` | 换 **${wideCell}** |`,
    `| **2. 大陆咖啡雷达召回** | \`plannerAmapGrounding.ts\` (643行)、\`nomad-planner-amap-intents.ts\` | 改到 Cloudflare 后端统一走 **${wideCell}** |`,
  ].join("\n");
  const channel = {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: E2E_NOW,
  };
  const history = [{
    messageId: "message-wide-table",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body,
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  }];

  await openGeneralChannelWithHistory(page, channel, history);
  const row = page.locator(".app-message-row", { hasText: "去高德依赖表" });
  const viewScroller = row.locator(".message-table-scroll");
  await expect(viewScroller).toBeVisible();
  const readMetrics = async (scroller: ReturnType<typeof row.locator>) => scroller.evaluate((element) => {
    const table = element.querySelector("table")!;
    const tableStyle = getComputedStyle(table);
    const bodyRow = table.querySelector("tbody tr:last-child") ?? table.querySelector("tr:last-child")!;
    const colWidths = Array.from(bodyRow.children).map((cell) => Math.round(cell.getBoundingClientRect().width));
    return {
      canScroll: element.scrollWidth > element.clientWidth + 1,
      overflowX: getComputedStyle(element).overflowX,
      tableLayout: tableStyle.tableLayout,
      tableOverflow: tableStyle.overflow,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      colWidths,
    };
  });

  await expect.poll(async () => {
    const m = await readMetrics(viewScroller);
    return { canScroll: m.canScroll, overflowX: m.overflowX, tableLayout: m.tableLayout, tableOverflow: m.tableOverflow };
  }).toEqual({ canScroll: true, overflowX: "auto", tableLayout: "auto", tableOverflow: "visible" });
  const viewMetrics = await readMetrics(viewScroller);
  const viewScrollLeft = await viewScroller.evaluate((element) => {
    element.scrollLeft = 140;
    return element.scrollLeft;
  });
  expect(viewScrollLeft).toBeGreaterThan(0);

  // Clicking into the scrolled table enters edit mode with identical table-layout: auto,
  // matching column widths (no snap to equal thirds), and preserved horizontal scrollLeft.
  await row.locator("td").first().click();
  const editor = row.locator('[data-live-block-editor="edit"]');
  await expect(editor).toBeVisible();
  const editScroller = editor.locator(".message-table-scroll");
  await expect(editScroller).toBeVisible();
  await expect.poll(async () => {
    const m = await readMetrics(editScroller);
    return { canScroll: m.canScroll, overflowX: m.overflowX, tableLayout: m.tableLayout, tableOverflow: m.tableOverflow };
  }).toEqual({ canScroll: true, overflowX: "auto", tableLayout: "auto", tableOverflow: "visible" });
  const editMetrics = await readMetrics(editScroller);
  expect(editMetrics.colWidths.length).toBe(viewMetrics.colWidths.length);
  for (let i = 0; i < viewMetrics.colWidths.length; i += 1) {
    expect(Math.abs(editMetrics.colWidths[i]! - viewMetrics.colWidths[i]!)).toBeLessThanOrEqual(8);
  }
  expect(await editScroller.getAttribute("tabindex")).toBeNull();

  // Horizontal scroll works freely while the cursor is inside a cell, and wheel deltaX scrolls it.
  const box = await editScroller.boundingBox();
  expect(box).not.toBeNull();
  await editScroller.evaluate((element) => { element.scrollLeft = 0; });
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.wheel(180, 0);
  await expect.poll(() => editScroller.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});

test("interrupted @mention keeps prose quiet and exposes interrupt status in hover title and receipt", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const busy = { ...codexInstanceRecord(E2E_CHANNEL.id), status: "busy" as const };
  const socket = await routeHumanSocket(page);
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

  test("adapts the centered reading column proportionally when widening or zooming out and keeps right-click provenance", async ({ page }) => {
    const { timeline, row } = await openEditedDocumentChannel(page, "message-centered-edited");
    const prose = row.locator(".rich-message").first();
    await expect(prose).toBeVisible();

    // Docked right details rail stays permanently visible on xl+ desktop; widen
    // to 1680px so the reading column has symmetric breathing room beside the rail.
    await expect(page.getByRole("complementary", { name: "Channel details" })).toBeVisible();
    await page.setViewportSize({ width: 1680, height: 900 });

    const tailTrigger = page.getByTestId("document-tail-trigger");
    await expect(tailTrigger).toBeVisible();
    await tailTrigger.click();
    const tailSlot = page.getByTestId("document-tail-slot");
    await expect(tailSlot).toBeVisible();

    // No inline "edited" noise line below prose; edited time opens from right-click provenance.
    await expect(row).not.toContainText(/edited/iu);

    const measure = async () => {
      const [timelineBox, rowBox, proseBox, tailBox, rowPadding] = await Promise.all([
        // The reading surface excludes the reserved classic scrollbar gutter.
        timeline.evaluate((el) => ({ x: el.getBoundingClientRect().left + el.clientLeft, width: el.clientWidth })),
        row.boundingBox(),
        prose.boundingBox(),
        tailSlot.boundingBox(),
        row.evaluate((el) => {
          const style = getComputedStyle(el);
          return { pl: Number.parseFloat(style.paddingLeft), pr: Number.parseFloat(style.paddingRight) };
        }),
      ]);
      return { timelineBox: timelineBox!, rowBox: rowBox!, proseBox: proseBox!, tailBox: tailBox!, rowPadding };
    };

    const at1440 = await measure();
    expect(at1440.rowPadding.pl).toBe(56);
    expect(at1440.rowPadding.pr).toBe(56);
    const expected1440Row = Math.max(768 + 112, at1440.timelineBox.width * 0.82);
    expect(Math.abs(at1440.rowBox.width - expected1440Row)).toBeLessThanOrEqual(4);
    expect(at1440.proseBox.width).toBeGreaterThanOrEqual(760);

    const leftGap1440 = at1440.rowBox.x - at1440.timelineBox.x;
    const rightGap1440 = (at1440.timelineBox.x + at1440.timelineBox.width) - (at1440.rowBox.x + at1440.rowBox.width);
    expect(leftGap1440).toBeGreaterThan(20);
    expect(Math.abs(leftGap1440 - rightGap1440)).toBeLessThanOrEqual(2);
    expect(Math.abs(at1440.tailBox.x - at1440.rowBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(at1440.tailBox.width - at1440.rowBox.width)).toBeLessThanOrEqual(1);

    // Simulating zoom-out / wide desktop viewport: the reading column must expand proportionally (~82%) rather than freezing at 48rem (768px).
    await page.setViewportSize({ width: 2400, height: 1100 });
    await expect.poll(async () => (await prose.boundingBox())?.width ?? 0).toBeGreaterThan(at1440.proseBox.width + 400);
    const at2240 = await measure();
    const expected2240Row = at2240.timelineBox.width * 0.82;
    expect(Math.abs(at2240.rowBox.width - expected2240Row)).toBeLessThanOrEqual(4);
    const leftGap2240 = at2240.rowBox.x - at2240.timelineBox.x;
    const rightGap2240 = (at2240.timelineBox.x + at2240.timelineBox.width) - (at2240.rowBox.x + at2240.rowBox.width);
    expect(Math.abs(leftGap2240 - rightGap2240)).toBeLessThanOrEqual(2);
    expect(Math.abs(at2240.tailBox.width - at2240.rowBox.width)).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 1440, height: 860 });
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

const MERMAID_XYCHART_BODY = [
  "Pricing curve preview:",
  "",
  "```mermaid",
  "xychart-beta",
  '    title "单函数自然饱和曲线：加价率 (%) vs 上游折扣"',
  '    x-axis ["0.001折", "0.01折", "0.1折", "0.5折", "1折", "3折", "5折", "8折"]',
  '    y-axis "加价率 (%)" 0 --> 105',
  '    line "单函数曲线 (min=5%, max=100%, k=3.5, cap=95%)" [73.8, 68.2, 60.4, 52.1, 45.0, 31.2, 20.5, 9.4]',
  '    line "现行固定 +42%" [42.0, 42.0, 42.0, 42.0, 42.0, 42.0, 42.0, 42.0]',
  "```",
  "",
  "```mermaid",
  "graph TD",
  "    A[Invalid -->",
  "```",
].join("\n");

test("channel renders mermaid xychart-beta diagrams with Diagram/Code toggle and clean syntax-error fallback", async ({ page }) => {
  await openSingleMessageChannel(page, "message-mermaid-diagrams", MERMAID_XYCHART_BODY);
  const cards = page.locator('.app-message-row .message-code-block[data-mermaid="true"]');
  await expect(cards).toHaveCount(2);

  // 1. Valid xychart-beta renders an SVG diagram inside the warm-paper card.
  const chartCard = cards.first();
  const canvas = chartCard.locator('[data-mermaid-canvas="true"]');
  await expect(canvas).toHaveAttribute("data-mermaid-state", "ready", { timeout: 15_000 });
  const svg = canvas.locator("svg");
  await expect(svg).toBeVisible();
  const svgBox = await svg.boundingBox();
  expect(svgBox?.width ?? 0).toBeGreaterThan(200);
  expect(svgBox?.height ?? 0).toBeGreaterThan(120);

  // 2. Code / Diagram toggle reveals source and switches back to rendered SVG.
  await chartCard.getByRole("button", { name: "View Mermaid source" }).click();
  await expect(chartCard.locator("pre code")).toContainText("xychart-beta");
  await expect(canvas).toBeHidden();
  await chartCard.getByRole("button", { name: "Show rendered diagram" }).click();
  await expect(svg).toBeVisible();

  // 3. Broken Mermaid syntax falls back cleanly to raw source without leaking error SVGs to document.body.
  const brokenCard = cards.nth(1);
  await expect(brokenCard).toContainText("Could not render Mermaid diagram");
  await expect(brokenCard.locator("pre code")).toContainText("A[Invalid -->");
  await expect(page.locator("body > [id^='dxm-mmd'], body > [id^='xm-mmd'], body > svg[aria-roledescription='error']")).toHaveCount(0);
});

const LATEX_MATH_BODY = [
  "把从用户 `pointerdown` 到首帧可见的完整执行定义为有向无环图 $G_m = (V_m, E_m)$（模式 $m \\in \\{\\text{hit},\\ \\text{preload},\\ \\text{miss}\\}$），预算 $5 到 $10，行内代码 `$G_m$` 保持原文：",
  "",
  "$$T_{\\max}(m, e) \\;:=\\; \\max_{\\pi \\in \\text{Paths}(G_m)} \\sum_{v \\in \\pi} \\Big( c_0(v) \\;+\\; c_{\\text{item}}(v)\\cdot N(v, e) \\Big)$$",
  "",
  "```tex",
  "$$x^2 + y^2 = 1$$",
  "```",
].join("\n");

test("channel renders inline and display LaTeX formulas via KaTeX while preserving code and currency", async ({ page }) => {
  await openSingleMessageChannel(page, "message-latex-math", LATEX_MATH_BODY);
  const row = page.locator(".app-message-row").first();

  const inlineMath = row.locator('[data-math-formula="inline"]');
  await expect(inlineMath).toHaveCount(2);
  await expect(inlineMath.nth(0)).toHaveAttribute("data-math-state", "ready", { timeout: 15_000 });
  await expect(inlineMath.nth(1)).toHaveAttribute("data-math-state", "ready", { timeout: 15_000 });
  await expect(inlineMath.nth(0).locator(".katex")).toBeVisible();
  await expect(inlineMath.nth(1).locator(".katex")).toBeVisible();

  const blockMath = row.locator('[data-math-formula="block"]');
  await expect(blockMath).toHaveCount(1);
  await expect(blockMath).toHaveAttribute("data-math-state", "ready", { timeout: 15_000 });
  await expect(blockMath.locator(".katex-display")).toBeVisible();
  const blockBox = await blockMath.locator(".katex-display").boundingBox();
  expect(blockBox?.width ?? 0).toBeGreaterThan(100);
  expect(blockBox?.height ?? 0).toBeGreaterThan(20);

  // Lazy KaTeX stylesheet must be injected once into <head>.
  await expect(page.locator('head link[data-xmatrix-katex-css="true"]')).toHaveCount(1);

  // Currency prose, inline code, and fenced code blocks must stay literal text.
  await expect(row).toContainText("预算 $5 到 $10");
  await expect(row.locator("p code", { hasText: "$G_m$" })).toHaveCount(1);
  const codeBlock = row.locator(".message-code-block pre code");
  await expect(codeBlock).toContainText("$$x^2 + y^2 = 1$$");
  await expect(codeBlock.locator(".katex")).toHaveCount(0);
});
