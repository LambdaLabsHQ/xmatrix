import { sectionEdit, stubSectionEdit } from "./edited-memory-fixture";
import { expect, test, type Page } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_NOW,
  E2E_SPACE,
  E2E_USER_SENDER,
  conversationOpened,
  fixtureJson,
  installWorkspaceStubs,
  routeHumanSocket,
} from "./workspace-fixtures";

const WIDE_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120" viewBox="0 0 400 120"><rect width="400" height="120" fill="#557799"/></svg>`;
const SQUARE_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="#779955"/></svg>`;
const SQUARE_SVG_DATA_URL = `data:image/svg+xml;base64,${Buffer.from(SQUARE_SVG).toString("base64")}`;

async function stubSpacePageFixture(page: Page, pageId: string, title: string, body: string) {
  await fixtureJson(page, "space-pages-list", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages`, {
    pages: [{
      pageId,
      parentPageId: null,
      title,
      position: "V",
      accessMode: "open",
      headRevision: 1,
      agentSuggestOnly: false,
      canEdit: true,
      updatedAt: E2E_NOW,
    }],
  });
  await fixtureJson(page, "space-page-detail", `**/api/xmatrix/spaces/${E2E_SPACE.id}/pages/${pageId}**`, {
    page: {
      pageId,
      spaceId: E2E_SPACE.id,
      parentPageId: null,
      title,
      body,
      revision: 1,
      headRevision: 1,
      canEdit: true,
      updatedAt: E2E_NOW,
      createdAt: E2E_NOW,
    },
  });
}

async function openParityChannel(
  page: Page,
  history: ReadonlyArray<Record<string, unknown>>,
  beforeGoto?: () => Promise<void>,
) {
  const channel = {
    ...E2E_CHANNEL,
    messageCount: history.length,
    lastMessageSequence: history.length,
    historyHeadSequence: history.length,
    updatedAt: E2E_NOW,
  };
  const socket = await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
  });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [channel] });
  await fixtureJson(page, "channel-general-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: history,
    hasMore: false,
  });
  if (beforeGoto) await beforeGoto();
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  return socket;
}

function snapBlockLayout(page: Page, id: string, phase: "read" | "edit") {
  return page.locator(`.app-message-timeline [id="message:${id}"]`).evaluate((rowEl, phase) => {
    const scroller = rowEl.closest<HTMLElement>(".app-message-timeline")!;
    const prose = phase === "read"
      ? rowEl.querySelector<HTMLElement>(".rich-message")
      : rowEl.querySelector<HTMLElement>('[data-live-block-editor="edit"]');
    const r = rowEl.getBoundingClientRect();
    const p = prose!.getBoundingClientRect();
    const table = prose!.querySelector("table");
    const tableScroll = prose!.querySelector(".message-table-scroll");
    const pre = prose!.querySelector("pre");
    const img = prose!.querySelector("img:not(.ProseMirror-separator)");
    const imgs = Array.from(prose!.querySelectorAll("img:not(.ProseMirror-separator)")).map((el) => {
      const ir = el.getBoundingClientRect();
      return {
        left: Number(ir.left.toFixed(1)),
        top: Number(ir.top.toFixed(1)),
        w: Number(ir.width.toFixed(1)),
        h: Number(ir.height.toFixed(1)),
      };
    });
    return {
      scrollTop: scroller.scrollTop,
      scrollHeight: scroller.scrollHeight,
      rowTop: r.top,
      rowHeight: r.height,
      proseTop: p.top,
      proseHeight: p.height,
      tableLayout: table ? getComputedStyle(table).tableLayout : null,
      tableOverflowX: tableScroll ? getComputedStyle(tableScroll).overflowX : null,
      thWidths: table ? Array.from(table.querySelectorAll("th")).map((el) => Number(el.getBoundingClientRect().width.toFixed(1))) : null,
      preWhiteSpace: pre ? getComputedStyle(pre).whiteSpace : null,
      imgW: img ? Number(img.getBoundingClientRect().width.toFixed(1)) : null,
      imgH: img ? Number(img.getBoundingClientRect().height.toFixed(1)) : null,
      imgs,
      attachedCursors: rowEl.querySelectorAll("[data-block-attached-cursors]").length,
    };
  }, phase);
}

test.describe("Channel read vs edit zero-shift layout parity", () => {
  test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { width: 1280, height: 920 } });

  test("preserves identical geometry, computed layout styles, chrome slots, tail slot, and scrollTop on click across all block kinds", async ({ page }) => {
    await page.route("**/e2e-wide-diagram.svg", (route) =>
      route.fulfill({ status: 200, contentType: "image/svg+xml", body: WIDE_SVG }),
    );
    await page.route("**/e2e-att-1.svg", (route) =>
      route.fulfill({ status: 200, contentType: "image/svg+xml", body: SQUARE_SVG }),
    );
    await page.route("**/e2e-att-2.svg", (route) =>
      route.fulfill({ status: 200, contentType: "image/svg+xml", body: SQUARE_SVG }),
    );

    const pageId = "11111111-1111-1111-1111-111111111111";
    const history = [
      {
        messageId: "p-hr-first",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "---\n\n# 一级标题\n\n## 二级标题\n\n普通段落含软换行\n第二行紧跟其后。",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-lists",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: [
          "- 普通列表项一",
          "  - 嵌套子项 A",
          "  - 嵌套子项 B",
          "- 松散列表项首段",
          "",
          "  松散列表项次段（段距 16px）",
          "",
          "- [x] 已完成任务项",
          "  - 任务内嵌套子项",
          "- [ ] 待办任务项 **加粗** 与 `code` 混排",
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-blockquote",
        channelId: E2E_CHANNEL.id,
        sequence: 3,
        body: "> ## 引用内标题\n>\n> - 引用内列表项\n>\n> 引用内第二段正文。",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-wide-table",
        channelId: E2E_CHANNEL.id,
        sequence: 4,
        body: [
          "| ID | Component | Detailed Layout Invariant Description | Status | Owner |",
          "| --- | --- | --- | --- | --- |",
          "| 1 | `LiveBlockEditor` | Preserves natural auto column widths and horizontal scroll without fixed squishing | Pass | Alice |",
          "| 2 | `RichMessageContent` | Hairline row separators only, matching Apple Notes paper tables across viewports | Pass | Bob |",
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-code",
        channelId: E2E_CHANNEL.id,
        sequence: 5,
        body: [
          "```typescript",
          "export const extremelyLongSingleLineOfCodeToVerifyHorizontalScrollVsPreWrapBehaviorInChannelLiveBlockEditor = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((x) => x * 2);",
          "```",
          "",
          "```",
          "plain fence line without language label that is intentionally very long so pre-wrap vs pre immediately diverges in height",
          "```",
        ].join("\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-mentions-refs",
        channelId: E2E_CHANNEL.id,
        sequence: 6,
        body: `请检查 @antigravity 以及文档 \`page:${pageId}\` 和普通引用 page:${pageId} 的排版宽度。`,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-external-img",
        channelId: E2E_CHANNEL.id,
        sequence: 7,
        body: "图片前文字\n\n![Wide diagram](/e2e-wide-diagram.svg)\n\n图片后文字",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-picture-row",
        channelId: E2E_CHANNEL.id,
        sequence: 8,
        body: "![one](attachment:1)\n![two](attachment:2)\n\n图下正文。",
        attachments: [
          { id: "att-1", kind: "image", name: "one.svg", mimeType: "image/svg+xml", size: 120, dataUrl: SQUARE_SVG_DATA_URL },
          { id: "att-2", kind: "image", name: "two.svg", mimeType: "image/svg+xml", size: 120, dataUrl: SQUARE_SVG_DATA_URL },
        ],
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-inline-att",
        channelId: E2E_CHANNEL.id,
        sequence: 9,
        body: "前文 ![one](attachment:1) 后文。",
        attachments: [
          { id: "att-1", kind: "image", name: "one.svg", mimeType: "image/svg+xml", size: 120, dataUrl: SQUARE_SVG_DATA_URL },
        ],
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-agent-cursor",
        channelId: E2E_CHANNEL.id,
        sequence: 10,
        body: "带 Agent 协作光标的正文块，点击编辑时下方不得额外插入 BlockAttachedCursors。",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-tall-block",
        channelId: E2E_CHANNEL.id,
        sequence: 11,
        body: Array.from({ length: 16 }, (_, i) => `第 ${i + 1} 段长块文本，验证局部可见时点击聚焦不触发视口滚动跳变。`).join("\n\n"),
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-edited-diff",
        channelId: E2E_CHANNEL.id,
        sequence: 12,
        body: "这是一条已编辑的消息正文，带底部版本差异栏。",
        editedAt: E2E_NOW,
        previousBody: "原始消息正文。",
        editedBy: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-sentinel",
        channelId: E2E_CHANNEL.id,
        sequence: 13,
        body: "末尾哨兵块。",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ];

    const socket = await openParityChannel(page, history, () =>
      stubSpacePageFixture(page, pageId, "设计规范", "# 设计规范\n"),
    );
    await expect(page.locator('[id="message:p-sentinel"]')).toBeVisible();
    await conversationOpened(page);
    await expect.poll(socket.connections).toBeGreaterThan(0);

    // Attach a live Agent thinking cursor on `p-agent-cursor`.
    socket.send({
      type: "channel_working_cursors",
      channelId: E2E_CHANNEL.id,
      cursors: [
        {
          actor: { kind: "agent", id: "inst-ag-1", name: "antigravity:1", harness: "codex" },
          blockId: "p-agent-cursor",
          verb: "thinking",
          since: E2E_NOW,
          updatedAt: Date.now(),
        },
      ],
    });
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(250);

    // Scroll to top to walk every block in order
    await page.evaluate(() => {
      const scroller = document.querySelector(".app-message-timeline") as HTMLElement;
      scroller.scrollTop = 0;
    });
    await expect(page.locator('[id="message:p-hr-first"]')).toBeVisible();

    const orderedIds = [
      "p-hr-first",
      "p-lists",
      "p-blockquote",
      "p-wide-table",
      "p-code",
      "p-mentions-refs",
      "p-external-img",
      "p-picture-row",
      "p-inline-att",
      "p-agent-cursor",
      "p-tall-block",
      "p-edited-diff",
    ];

    const failures: string[] = [];
    for (const id of orderedIds) {
      const row = page.locator(`[id="message:${id}"]`);
      if (id === "p-edited-diff") {
        await page.evaluate(() => {
          const scroller = document.querySelector(".app-message-timeline") as HTMLElement;
          scroller.scrollTop = scroller.scrollHeight;
        });
      }
      await expect(row).toBeVisible();
      await row.scrollIntoViewIfNeeded();
      await page.waitForTimeout(80);
      if (id === "p-tall-block") {
        await page.evaluate(() => {
          const scroller = document.querySelector(".app-message-timeline") as HTMLElement;
          const el = document.getElementById("message:p-tall-block")!;
          const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
          scroller.scrollTop = top + 240;
        });
        await page.waitForTimeout(80);
      }

      const before = await snapBlockLayout(page, id, "read");
      if (id === "p-tall-block") {
        await row.locator(".rich-message p").nth(7).click({ position: { x: 40, y: 10 } });
      } else if (id === "p-picture-row") {
        await row.locator(".rich-message p").last().click({ position: { x: 24, y: 10 } });
      } else {
        await row.locator(".rich-message").click({ position: { x: 24, y: 12 } });
      }
      await expect(row.locator('[data-live-block-editor="edit"]')).toBeVisible();
      await page.waitForTimeout(100);
      const after = await snapBlockLayout(page, id, "edit");

      const checkDelta = (metric: string, a: number, b: number) => {
        if (Math.abs(a - b) > 1) {
          failures.push(`${id} ${metric}: before=${b.toFixed(2)} after=${a.toFixed(2)} delta=${(a - b).toFixed(2)}`);
        }
      };
      checkDelta("scrollTop", after.scrollTop, before.scrollTop);
      checkDelta("scrollHeight", after.scrollHeight, before.scrollHeight);
      checkDelta("rowTop", after.rowTop, before.rowTop);
      checkDelta("rowHeight", after.rowHeight, before.rowHeight);
      checkDelta("proseTop", after.proseTop, before.proseTop);
      checkDelta("proseHeight", after.proseHeight, before.proseHeight);
      if (after.attachedCursors !== before.attachedCursors) {
        failures.push(`${id} attachedCursors: before=${before.attachedCursors} after=${after.attachedCursors}`);
      }

      if (id === "p-wide-table") {
        if (after.tableLayout !== "auto") failures.push(`${id} tableLayout=${after.tableLayout}`);
        if (after.tableOverflowX !== "auto") failures.push(`${id} tableOverflowX=${after.tableOverflowX}`);
        if (JSON.stringify(after.thWidths) !== JSON.stringify(before.thWidths)) {
          failures.push(`${id} thWidths: before=${JSON.stringify(before.thWidths)} after=${JSON.stringify(after.thWidths)}`);
        }
      }
      if (id === "p-code" && after.preWhiteSpace !== "pre") {
        failures.push(`${id} preWhiteSpace=${after.preWhiteSpace}`);
      }
      if (id === "p-external-img" && (after.imgW !== before.imgW || after.imgH !== before.imgH)) {
        failures.push(`${id} img: before=${before.imgW}x${before.imgH} after=${after.imgW}x${after.imgH}`);
      }
      if (id === "p-picture-row") {
        if (
          after.imgs.length !== 2
          || Math.abs(after.imgs[0]!.top - after.imgs[1]!.top) > 1
          || Math.abs(after.imgs[0]!.left - before.imgs[0]!.left) > 1
          || Math.abs(after.imgs[1]!.left - before.imgs[1]!.left) > 1
        ) {
          failures.push(`${id} imgs: before=${JSON.stringify(before.imgs)} after=${JSON.stringify(after.imgs)}`);
        }
      }

      await page.keyboard.press("Escape");
      await expect(row.locator('[data-live-block-id="p-complex-flow"][data-live-block-focused="true"]')).toHaveCount(0);
    }
    expect(failures, failures.join("\n")).toEqual([]);
  });

  test("keeps open persisted tail draft slot mounted with <= 1px shift when clicking a block above to edit", async ({ page }) => {
    const history = [
      {
        messageId: "p-tail-prev",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "上方已有消息块，点击进入编辑时下方已打开的草稿槽位不能被卸载。",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ];
    await page.addInitScript((channelId) => {
      sessionStorage.setItem(
        "xmatrix:composer-drafts:v1:e2e-user",
        JSON.stringify({ [channelId]: { text: "Unsent tail draft", workspaceTarget: null } }),
      );
    }, E2E_CHANNEL.id);
    await openParityChannel(page, history);
    await expect(page.locator('[id="message:p-tail-prev"]')).toBeVisible();
    await expect(page.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]')).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(150);

    const readTailMetrics = () =>
      page.evaluate(() => ({
        tailVisible: Boolean(document.querySelector('[data-testid="document-tail-slot"]')),
        scrollHeight: document.querySelector(".app-message-timeline")!.scrollHeight,
        scrollTop: document.querySelector(".app-message-timeline")!.scrollTop,
      }));
    const tailBefore = await readTailMetrics();
    expect(tailBefore.tailVisible).toBe(true);
    await page.locator('[id="message:p-tail-prev"] .rich-message').click({ position: { x: 20, y: 10 } });
    await expect(page.locator('[id="message:p-tail-prev"] [data-live-block-editor="edit"]')).toBeVisible();
    await page.waitForTimeout(120);
    const tailAfter = await readTailMetrics();
    expect(tailAfter.tailVisible).toBe(true);
    expect(Math.abs(tailAfter.scrollHeight - tailBefore.scrollHeight)).toBeLessThanOrEqual(1);
    expect(Math.abs(tailAfter.scrollTop - tailBefore.scrollTop)).toBeLessThanOrEqual(1);
  });

  test("keeps inline Memory windows, collapsed long code blocks, GFM callouts, and collapsed TaskPlanCard stable at <=1px shift with exact caret landing", async ({ page }) => {
    const memPageId = "22222222-2222-2222-2222-222222222222";
    const longCode = [
      "```typescript",
      ...Array.from({ length: 34 }, (_, i) => `export const line_${i + 1} = "long code block row ${i + 1}";`),
      "```",
    ].join("\n");
    const complexBody = [
      `先看关联记忆块 \`page:${memPageId}#架构\` 以及连接器 [App Store Connect](xmatrix:connector/appstoreconnect)。`,
      "",
      "> [!NOTE]",
      "> 这是一段 GFM Callout 提示卡片，阅读态与编辑态必须共享同一卡片结构与高度。",
      "",
      "- [x] 第一步：分析复杂 Flow 布局跳变根因",
      "- [ ] 第二步：收口阅读态与编辑态单一组件实现",
      "- [ ] 第三步：补齐闭世界形式化门禁与浏览器回归",
      "",
      longCode,
      "",
      "目标点击段落：光标必须精准落在这里，不能因为上方记忆块或代码块跳变而错位。",
      "",
      "末尾收尾段落：用于验证点击目标段落后下方文本也不发生跳变。",
    ].join("\n");

    const history = [
      {
        messageId: "p-complex-flow",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: complexBody,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "p-complex-tail",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: "复杂消息后的下一条消息。",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ];

    await openParityChannel(page, history, async () => {
      await stubSectionEdit(page, sectionEdit(memPageId, "架构", "Flow 架构记忆"));
      await stubSpacePageFixture(
        page,
        memPageId,
        "Flow 架构记忆",
        [
          "# Flow 架构记忆",
          "",
          "## 架构",
          "",
          "阅读态与编辑态必须共享同一份组件与状态，不允许进入编辑态时卸载重挂载记忆块。",
          "",
          "- 段落内嵌卡片跨态保活",
          "- 长代码块默认 26 行折叠跨态一致",
        ].join("\n"),
      );
    });

    const row = page.locator('[id="message:p-complex-flow"]');
    await expect(row).toBeVisible();
    await expect(row.locator('[data-testid="flow-paragraph-inline-embeds"] [data-testid="memory-live-window"]')).toBeVisible();
    await expect(row.locator('[data-callout="note"]')).toBeVisible();
    await expect(row.locator('[data-task-card="true"]')).toBeVisible();
    await expect(row.locator("button", { hasText: "Show all 34 lines" })).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(200);

    const assertZeroJumpClick = async (label: string) => {
      const targetPara = row.locator(".rich-message p", { hasText: "目标点击段落：光标必须精准落在这里" });
      await targetPara.scrollIntoViewIfNeeded();
      await page.waitForTimeout(80);
      const before = await page.evaluate(() => {
        const scroller = document.querySelector(".app-message-timeline") as HTMLElement;
        const rowEl = document.getElementById("message:p-complex-flow")!;
        const prose = rowEl.querySelector<HTMLElement>(".rich-message")!;
        const target = Array.from(prose.querySelectorAll("p")).find((p) => p.textContent?.includes("目标点击段落"))!;
        const memWin = prose.querySelector<HTMLElement>('[data-testid="flow-paragraph-inline-embeds"] [data-testid="memory-live-window"]');
        return {
          scrollTop: scroller.scrollTop,
          scrollHeight: scroller.scrollHeight,
          rowHeight: rowEl.getBoundingClientRect().height,
          proseHeight: prose.getBoundingClientRect().height,
          targetTop: target.getBoundingClientRect().top,
          memInline: Boolean(memWin),
          memTop: memWin ? memWin.getBoundingClientRect().top : -1,
        };
      });
      expect(before.memInline, `${label}: Memory window must be inline in Read mode`).toBe(true);

      await targetPara.click({ position: { x: 48, y: 12 } });
      await expect(row.locator('[data-live-block-id="p-complex-flow"]')).toBeVisible();
      await page.waitForTimeout(120);

      const after = await page.evaluate(() => {
        const scroller = document.querySelector(".app-message-timeline") as HTMLElement;
        const rowEl = document.getElementById("message:p-complex-flow")!;
        const editor = rowEl.querySelector<HTMLElement>('[data-live-block-id="p-complex-flow"]')!;
        const target = Array.from(editor.querySelectorAll("p")).find((p) => p.textContent?.includes("目标点击段落"))!;
        const memWin = editor.querySelector<HTMLElement>('[data-testid="flow-paragraph-inline-embeds"] [data-testid="memory-live-window"]');
        const sel = window.getSelection();
        const anchorNode = sel?.anchorNode ?? null;
        const anchorEl = anchorNode ? (anchorNode.nodeType === 1 ? (anchorNode as Element) : anchorNode.parentElement) : null;
        const caretParagraphText = anchorEl?.closest("p")?.textContent ?? "";
        return {
          scrollTop: scroller.scrollTop,
          scrollHeight: scroller.scrollHeight,
          rowHeight: rowEl.getBoundingClientRect().height,
          proseHeight: editor.getBoundingClientRect().height,
          targetTop: target.getBoundingClientRect().top,
          memInline: Boolean(memWin),
          memTop: memWin ? memWin.getBoundingClientRect().top : -1,
          caretParagraphText,
          hasCallout: Boolean(editor.querySelector('[data-callout="note"]')),
          hasCodeExpandBtn: Boolean(editor.querySelector("button")?.textContent) || Array.from(editor.querySelectorAll("button")).some((b) => b.textContent?.includes("Show all 34 lines")),
        };
      });

      expect(after.memInline, `${label}: Memory window must stay inline in Edit mode (never teleported to footer)`).toBe(true);
      expect(after.hasCallout, `${label}: GFM Callout must render as data-callout in Edit mode`).toBe(true);
      expect(after.hasCodeExpandBtn, `${label}: Long code block must stay collapsed in Edit mode`).toBe(true);
      expect(Math.abs(after.scrollTop - before.scrollTop), `${label}: scrollTop jump`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.scrollHeight - before.scrollHeight), `${label}: scrollHeight jump`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.rowHeight - before.rowHeight), `${label}: rowHeight jump`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.proseHeight - before.proseHeight), `${label}: proseHeight jump`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.targetTop - before.targetTop), `${label}: clicked paragraph top jump`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.memTop - before.memTop), `${label}: inline Memory window top jump`).toBeLessThanOrEqual(1);
      expect(after.caretParagraphText, `${label}: caret must land inside clicked target paragraph`).toContain("目标点击段落：光标必须精准落在这里");

      await page.keyboard.press("Escape");
      await expect(row.locator('[data-live-block-id="p-complex-flow"][data-live-block-focused="true"]')).toHaveCount(0);
    };

    // Case 1: Expanded inline Memory window + expanded TaskPlanCard + default-collapsed 34-line code block + Callout.
    await assertZeroJumpClick("expanded-memory");

    // Case 2: Collapse BOTH the inline Memory window AND the TaskPlanCard in Read mode, then click below —
    // neither may spontaneously expand or jump when entering Edit mode!
    await row.locator('[data-testid="memory-live-window-collapse"]').click();
    await row.locator('[data-task-card="true"] button[aria-label="Collapse steps"]').click();
    await expect(row.locator('[data-testid="memory-live-window-body"]')).toHaveCount(0);
    await expect(row.locator('[data-task-card="true"][data-collapsed="true"]')).toBeVisible();
    await assertZeroJumpClick("collapsed-memory-and-task");
  });

  test("renders Chrome extension attributed quotes as one flat warm-paper slip with 0px Read <-> Edit parity and deduplicated browserPage footer", async ({ page }) => {
    const tweetUrl = "https://x.com/seboliver/status/1912345678901234567";
    const tweetTitle =
      "X 上的 Sebastian Oliver：“What if your day streamed into a unified inbox... Chat with work your agents bring, 1 click to complete, tracked across places and tasks. All day, proactively https://t.co/KuGnMX4sFt” / X";
    const history = [
      {
        messageId: "m-chrome-attributed-quote",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: [
          "> Chat with work your agents bring, 1 click to complete, tracked across places and tasks. All day, proactively",
          "",
          `— [${tweetTitle}](${tweetUrl})`,
          "",
          "看起来很不错，这是什么产品？",
        ].join("\n"),
        metadata: {
          browserPage: {
            title: tweetTitle,
            href: tweetUrl,
          },
        },
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-chrome-page-only",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: "整页提问但未划词引用的消息，底部应保留网页来源行。",
        metadata: {
          browserPage: {
            title: "xMatrix Docs",
            href: "https://docs.example.com/guide",
          },
        },
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ];

    await openParityChannel(page, history);
    const quoteRow = page.locator('[id="message:m-chrome-attributed-quote"]');
    const pageOnlyRow = page.locator('[id="message:m-chrome-page-only"]');
    await expect(quoteRow).toBeVisible();
    await expect(pageOnlyRow).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(150);

    // Duplicate browserPage footer is suppressed when the attributed quote already links to the same URL,
    // while a page-only message without a quote keeps its browserPage footer.
    await expect(quoteRow.locator(".message-browser-page")).toHaveCount(0);
    await expect(pageOnlyRow.locator(".message-browser-page")).toHaveCount(1);

    const readSnap = await page.evaluate(() => {
      const rowEl = document.getElementById("message:m-chrome-attributed-quote")!;
      const bodyEl = rowEl.querySelector<HTMLElement>('blockquote[data-attributed-quote="body"]')!;
      const sourceEl = rowEl.querySelector<HTMLElement>('p[data-attributed-quote="source"]')!;
      const linkEl = sourceEl.querySelector<HTMLAnchorElement>("a")!;
      const titleEl = sourceEl.querySelector<HTMLElement>("a > span") ?? linkEl;
      const questionEl = Array.from(rowEl.querySelectorAll<HTMLElement>(".rich-message p")).find((p) =>
        p.textContent?.includes("看起来很不错"),
      )!;
      const bodyCs = getComputedStyle(bodyEl);
      const sourceCs = getComputedStyle(sourceEl);
      const linkCs = getComputedStyle(linkEl);
      const bodyBox = bodyEl.getBoundingClientRect();
      const sourceBox = sourceEl.getBoundingClientRect();
      return {
        rowHeight: rowEl.getBoundingClientRect().height,
        bodyTop: bodyBox.top,
        bodyBottom: bodyBox.bottom,
        bodyHeight: bodyBox.height,
        bodyBg: bodyCs.backgroundColor,
        bodyBorderTop: bodyCs.borderTopWidth,
        bodyShadow: bodyCs.boxShadow,
        bodyRadiusTopLeft: bodyCs.borderTopLeftRadius,
        bodyRadiusBottomLeft: bodyCs.borderBottomLeftRadius,
        sourceTop: sourceBox.top,
        sourceHeight: sourceBox.height,
        sourceBg: sourceCs.backgroundColor,
        sourceBorderTop: sourceCs.borderTopWidth,
        sourceShadow: sourceCs.boxShadow,
        sourceRadiusTopLeft: sourceCs.borderTopLeftRadius,
        sourceRadiusBottomLeft: sourceCs.borderBottomLeftRadius,
        sourceKind: sourceEl.dataset.attributedQuoteKind,
        sourceText: sourceEl.innerText ?? "",
        linkFontSize: linkCs.fontSize,
        linkUnderline: linkCs.textDecorationLine,
        titleOverflow: getComputedStyle(titleEl).textOverflow,
        questionTop: questionEl.getBoundingClientRect().top,
      };
    });

    expect(readSnap.sourceKind).toBe("web");
    expect(Math.abs(readSnap.sourceTop - readSnap.bodyBottom), "quote body and source footer must fuse flush").toBeLessThanOrEqual(1);
    expect(readSnap.bodyBg).toBe(readSnap.sourceBg);
    expect(readSnap.bodyBorderTop).toBe("0px");
    expect(readSnap.sourceBorderTop).toBe("0px");
    expect(readSnap.bodyShadow).toBe("none");
    expect(readSnap.sourceShadow).toBe("none");
    expect(readSnap.bodyRadiusTopLeft).toBe("10px");
    expect(readSnap.bodyRadiusBottomLeft).toBe("0px");
    expect(readSnap.sourceRadiusTopLeft).toBe("0px");
    expect(readSnap.sourceRadiusBottomLeft).toBe("10px");
    expect(readSnap.sourceHeight, "source caption must stay a compact single line even for long X titles").toBeLessThanOrEqual(42);
    expect(readSnap.linkFontSize).toBe("12px");
    expect(readSnap.linkUnderline).not.toContain("underline");
    expect(readSnap.titleOverflow).toBe("ellipsis");
    expect(readSnap.sourceText).toContain("x.com");
    expect(readSnap.sourceText).not.toContain("— ");

    // Click the question paragraph to enter Edit mode and verify 0px layout parity.
    const questionPara = quoteRow.locator(".rich-message p", { hasText: "看起来很不错" });
    await questionPara.click({ position: { x: 32, y: 10 } });
    await expect(quoteRow.locator('[data-live-block-editor="edit"]')).toBeVisible();
    await page.waitForTimeout(120);

    const editSnap = await page.evaluate(() => {
      const rowEl = document.getElementById("message:m-chrome-attributed-quote")!;
      const editor = rowEl.querySelector<HTMLElement>('[data-live-block-editor="edit"]')!;
      const bodyEl = editor.querySelector<HTMLElement>('blockquote[data-attributed-quote="body"]')!;
      const sourceEl = editor.querySelector<HTMLElement>('p[data-attributed-quote="source"]')!;
      const questionEl = Array.from(editor.querySelectorAll<HTMLElement>("p")).find((p) =>
        p.textContent?.includes("看起来很不错"),
      )!;
      const bodyBox = bodyEl.getBoundingClientRect();
      const sourceBox = sourceEl.getBoundingClientRect();
      return {
        rowHeight: rowEl.getBoundingClientRect().height,
        bodyHeight: bodyBox.height,
        bodyBottom: bodyBox.bottom,
        sourceTop: sourceBox.top,
        sourceHeight: sourceBox.height,
        questionTop: questionEl.getBoundingClientRect().top,
      };
    });

    expect(Math.abs(editSnap.sourceTop - editSnap.bodyBottom), "Edit mode quote + source must stay fused").toBeLessThanOrEqual(1);
    expect(Math.abs(editSnap.bodyHeight - readSnap.bodyHeight), "Read <-> Edit quote body height parity").toBeLessThanOrEqual(1);
    expect(Math.abs(editSnap.sourceHeight - readSnap.sourceHeight), "Read <-> Edit source caption height parity").toBeLessThanOrEqual(1);
    expect(Math.abs(editSnap.questionTop - readSnap.questionTop), "Read <-> Edit question top parity").toBeLessThanOrEqual(1);
    expect(Math.abs(editSnap.rowHeight - readSnap.rowHeight), "Read <-> Edit row height parity").toBeLessThanOrEqual(1);

    await page.keyboard.press("Escape");
    await expect(quoteRow.locator('[data-live-block-editor="edit"][data-live-block-focused="true"]')).toHaveCount(0);
  });
});

test.describe("Channel read vs edit zero-shift layout parity (mobile viewport)", () => {
  test.use({ deviceScaleFactor: 2, hasTouch: true, isMobile: true, viewport: { width: 393, height: 852 } });

  test("preserves identical geometry and scrollTop on tap-to-edit in mobile viewport", async ({ page }) => {
    const history = [
      {
        messageId: "m-hr-heading",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "---\n\n## 移动端标题\n\n- 第一项\n- 松散第二项\n\n  第二段正文",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
      {
        messageId: "m-edited",
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: "移动端已编辑正文块。",
        editedAt: E2E_NOW,
        previousBody: "旧正文。",
        editedBy: E2E_USER_SENDER,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ];
    await openParityChannel(page, history);
    await expect(page.locator('[id="message:m-edited"]')).toBeVisible();
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(200);

    for (const id of ["m-hr-heading", "m-edited"]) {
      const row = page.locator(`[id="message:${id}"]`);
      const before = await snapBlockLayout(page, id, "read");
      await row.locator(".rich-message").click({ position: { x: 24, y: 12 } });
      await expect(row.locator('[data-live-block-editor="edit"]')).toBeVisible();
      await page.waitForTimeout(100);
      const after = await snapBlockLayout(page, id, "edit");
      expect(Math.abs(after.scrollTop - before.scrollTop), `${id} mobile scrollTop`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.rowTop - before.rowTop), `${id} mobile rowTop`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.rowHeight - before.rowHeight), `${id} mobile rowHeight`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.proseTop - before.proseTop), `${id} mobile proseTop`).toBeLessThanOrEqual(1);
      expect(Math.abs(after.proseHeight - before.proseHeight), `${id} mobile proseHeight`).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await expect(row.locator('[data-live-block-id="p-complex-flow"][data-live-block-focused="true"]')).toHaveCount(0);
    }
  });
});
