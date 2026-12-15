import { expect, test } from "./fixtures";
import { draftValue, setDraftSelection } from "./composer-draft";
import { fixtureJson, fixtureRequestBodies, fixtureRequestRecords, fixtureRule } from "./in-page-api-fixtures";
import { channelHistory, expectCursorHover, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import {
  E2E_CHANNEL,
  E2E_MOBILE_CONTEXT,
  FIXTURE_AGENT_REGISTRATION,
  routeHumanSocket,
  type HumanSocketFrame,
} from "./workspace-fixtures";

type TrackB2Frame = HumanSocketFrame & {
  device?: { capabilities?: string[] };
  draft?: {
    draftId?: string;
    mode?: "edit" | "insert";
    blockId?: string;
    afterBlockId?: string;
    body?: string;
    caretOffset?: number;
    selectionStart?: number;
    selectionEnd?: number;
    active?: boolean;
  };
};

test.describe("Track B2 desktop borderless live editing", () => {
  test.use({ deviceScaleFactor: 2, hasTouch: false, isMobile: false, viewport: { height: 860, width: 1280 } });

  test("clicks Agent block with 0px jump, streams live_block_draft_v1, auto-commits after pause with notifyAgents, keeps Enter as normal newline (no double-Enter split), auto-commits inline insert without Send button, and renders remote live drafts", async ({ page }) => {
    const space = workingAgentsSpace(2, "live", { focusedInstances: 2 });
    const agent = space.agents[0]!.instances[0]!;
    const sent: TrackB2Frame[] = [];
    const rawHistory = channelHistory(3, "b2", (row) => (
      row === 1
        ? "这是人类写的第一段背景说明，支持跨块上下移动和实时协同选区。"
        : row === 2
          ? "这是第二段远端协作者即将原地直编的正文段落，包含关键结论与方案对比。"
          : "Agent 撰写的第三段分析：点击这里直接原地编辑。"
    ));
    const history = [
      rawHistory[0]!,
      rawHistory[1]!,
      {
        ...rawHistory[2]!,
        messageId: "b2-agent-block",
        from: {
          kind: "agent" as const,
          label: space.agents[0]!.name,
          userId: "e2e-user",
          email: space.agents[0]!.email,
          identityId: space.agents[0]!.id,
          instanceId: agent.id,
          channelInstanceId: "1",
          instanceLabel: agent.label,
          registration: FIXTURE_AGENT_REGISTRATION,
        },
      },
    ];
    const secondBlockId = history[1]!.messageId;

    const send = await openWorkingAgentsSpace(page, space, history, "Agent 撰写的第三段分析", {
      routeSocket: (target, onFrame) => routeHumanSocket(target, (frame, reply, connection) => {
        sent.push(frame as TrackB2Frame);
        onFrame?.(frame, reply, connection);
      }),
      fixtures: async () => {
        await fixtureRule(page, {
          id: "track-b2-patch-agent-block",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/b2-agent-block`,
          method: "PATCH",
          responder: {
            kind: "static",
            json: {
              message: {
                ...history[2],
                body: "Agent 撰写的第三段分析：点击这里可以直接原地编辑（人已直接补充），零弹窗零保存键。",
                editedAt: new Date().toISOString(),
              },
            },
          },
        });
        await fixtureRule(page, {
          id: "track-b2-post-gap-insert",
          pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages`,
          method: "POST",
          responder: {
            kind: "static",
            status: 201,
            json: {
              message: {
                messageId: "b2-inserted-1",
                channelId: E2E_CHANNEL.id,
                sequence: 4,
                body: "在块间隙直插新段",
                afterMessageId: "b2-agent-block",
                from: history[0]!.from,
                sentAt: new Date().toISOString(),
                reactions: [],
                annotations: [],
                attachments: [],
              },
            },
          },
        });
      },
    });

    // 1. WS handshake advertises `live_block_draft_v1`.
    const connectCaps = sent.find((frame) => frame.type === "human_connect")?.device?.capabilities ?? [];
    expect(connectCaps).toContain("live_block_draft_v1");

    // 2. Click directly into the Agent-authored block — opens borderless ProseMirror editor with ~0px height jump.
    const agentRow = page.locator('[id="message:b2-agent-block"]');
    const proseBoxBefore = (await agentRow.locator(".rich-message").boundingBox())!;
    await agentRow.locator(".rich-message").click({ position: { x: 120, y: 12 } });

    const liveEditor = agentRow.locator('[data-live-block-editor="edit"]');
    await expect(liveEditor).toBeVisible();
    await expect(agentRow.locator("textarea")).toHaveCount(0);
    await expect(agentRow.getByRole("button", { name: "Save" })).toHaveCount(0);

    const editorBox = (await liveEditor.boundingBox())!;
    expect(Math.abs(editorBox.height - proseBoxBefore.height)).toBeLessThanOrEqual(4);

    // 3. Type into the Agent block -> streams `user_live_block_draft` with valid offsets, then auto-commits after 1.5s pause with `notifyAgents: true`.
    await expect(liveEditor).toBeFocused();
    await page.keyboard.type("（人已直接补充）");
    await expect.poll(() => sent.some((frame) => (
      frame.type === "user_live_block_draft"
      && frame.draft?.mode === "edit"
      && frame.draft?.blockId === "b2-agent-block"
      && frame.draft?.active === true
      && frame.draft?.body?.includes("（人已直接补充）")
    ))).toBe(true);

    // Pause persists silently first (450ms), then settles with `notifyAgents: true` after the calm edit window (no Save button clicked!).
    await expect.poll(async () => {
      const patches = await fixtureRequestBodies(page, "track-b2-patch-agent-block") as Array<Record<string, unknown>>;
      return patches.some((p) => p.notifyAgents === true && String(p.body).includes("（人已直接补充）"));
    }, {
      timeout: 8_000,
    }).toBe(true);
    const patchBody = (await fixtureRequestBodies(page, "track-b2-patch-agent-block") as Array<Record<string, unknown>>)
      .find((p) => p.notifyAgents === true)!;
    expect(patchBody.notifyAgents).toBe(true);
    expect(String(patchBody.body)).toContain("（人已直接补充）");

    // 4. Remote collaborator Bob live-edits `secondBlockId` (with selection highlight) AND live-inserts a new block after `secondBlockId`.
    const remoteBody = "这是第二段远端协作者正在实时改写的正文段落，选中关键结论高亮中。";
    const selText = "选中关键结论高亮中";
    const selStart = remoteBody.indexOf(selText);
    const selEnd = selStart + selText.length;

    const sendBobDraft = (draft: Record<string, unknown>) => send({
      type: "channel_live_block_draft",
      channelId: E2E_CHANNEL.id,
      draft: {
        active: true,
        actor: { kind: "user", id: "user-bob", name: "Bob" },
        updatedAt: Date.now(),
        ...(draft.active === false ? {} : { expiresAt: Date.now() + 15_000 }),
        ...draft,
      },
    });
    const peerEdit = {
      draftId: "bob-edit-1",
      mode: "edit",
      blockId: secondBlockId,
      body: remoteBody,
      caretOffset: selEnd,
      selectionStart: selStart,
      selectionEnd: selEnd,
    };
    sendBobDraft(peerEdit);
    const remoteInsertText = "Bob 正在块间隙实时插入的新段落…";
    sendBobDraft({
      draftId: "bob-insert-1",
      mode: "insert",
      afterBlockId: secondBlockId,
      body: remoteInsertText,
      caretOffset: remoteInsertText.length,
    });

    const secondRow = page.locator(`[id="message:${secondBlockId}"]`);
    await expect(secondRow).toContainText("正在实时改写的正文段落");
    await expect(secondRow.locator('[data-collaborative-selection="true"]')).toHaveText(selText);
    await expect(secondRow.locator('[data-working-cursor-flag="true"]').first()).toContainText("Bob");

    const remoteInsertBlock = page.locator('[data-remote-live-insert-draft="bob-insert-1"]');
    await expect(remoteInsertBlock).toBeVisible();
    await expect(remoteInsertBlock).toContainText("Bob 正在块间隙实时插入的新段落…");
    await expect(remoteInsertBlock.locator('[data-working-cursor-flag="true"]')).toContainText("Bob");

    if (process.env.TRACK_B2_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.TRACK_B2_SCREENSHOT_DIR}/track-b2-desktop-1280.png` });
    }

    // Prose shown only for a remote draft must disappear with the preview.
    // A concurrent preview on the focused row cannot take the local editor.
    await expect(secondRow.locator('[data-live-block-editor="edit"]')).toHaveCount(0);
    sendBobDraft({ ...peerEdit, draftId: "bob-edit-focused", blockId: "b2-agent-block" });
    sendBobDraft({ ...peerEdit, active: false });
    await expect(secondRow.locator('[data-live-block-editor="edit"]')).toContainText(history[1]!.body);
    await expect(liveEditor).toBeFocused();
    expect(await draftValue(liveEditor)).toContain("人已直接补充");
    expect(await draftValue(liveEditor)).not.toContain(remoteBody);
    expect(sent.some(({ draft }) => draft?.blockId === secondBlockId && draft.active)).toBe(false);
    sendBobDraft({ ...peerEdit, draftId: "bob-edit-focused", blockId: "b2-agent-block", active: false });

    // 5. Zero Notion-style `+ ────` gap divider triggers and zero double-Enter split: pressing Enter twice
    //    stays a normal document paragraph break inside the live editor (never spawns an insert block).
    await expect(page.locator("[data-block-gap-after]")).toHaveCount(0);
    await expect(liveEditor).toBeVisible();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-live-block-editor="insert"]')).toHaveCount(0);
    await expect(liveEditor).toBeVisible();

    // 6. Returning to view mode and opening an inline block via right-click `Write here` shows zero Send button
    //    and auto-commits automatically after a brief pause (no double-Enter or ⌘↵ required).
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-message-body='b2-agent-block']")).toBeVisible();
    await page.locator("[data-message-body='b2-agent-block']").click({ button: "right" });
    await page.getByTestId("block-context-menu").getByRole("menuitem", { name: "Write here" }).click();
    const insertEditor = page.locator('[data-live-block-editor="insert"]');
    await expect(insertEditor).toBeVisible();
    await expect(page.getByTestId("live-block-send-button")).toHaveCount(0);
    await page.keyboard.type("在块下直插新段 @");
    await expect(page.getByTestId("live-block-mention-menu")).toBeVisible();
    await page.keyboard.press("Enter");

    await expect.poll(async () => (await fixtureRequestBodies(page, "track-b2-post-gap-insert")).length, {
      timeout: 5_000,
    }).toBeGreaterThanOrEqual(1);
    const postBody = (await fixtureRequestBodies(page, "track-b2-post-gap-insert"))[0] as Record<string, unknown>;
    expect(postBody.underMessageId).toBe("b2-agent-block");
    expect(String(postBody.body)).toContain("在块下直插新段 @");
    // Once the first insert lands, further typing must address the saved block;
    // broadcasting it as an insert would render a second copy for collaborators.
    const boundInsert = page.locator('[data-live-block-editor="edit"][data-live-block-id="b2-inserted-1"]');
    await expect(boundInsert).toBeVisible();
    await page.keyboard.type(" continued");
    await expect.poll(() => sent.some((frame) => frame.type === "user_live_block_draft"
      && frame.draft?.mode === "edit"
      && frame.draft.blockId === "b2-inserted-1"
      && frame.draft.active === true
      && frame.draft.body?.includes(" continued"))).toBe(true);
  });

  test("clicking a peer preview leaves the peer text out of local edits", async ({ page }) => {
    const history = channelHistory(2, "preview", (row) => row === 1 ? "Saved text" : "Another block");
    const first = history[0]!;
    const send = await openWorkingAgentsSpace(page, workingAgentsSpace(1, "live"), history, history[1]!.body, {
      fixtures: () => fixtureRule(page, {
        id: "preview-patch", method: "PATCH",
        pattern: `**/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/${first.messageId}**`,
        responder: { kind: "messageEdit", message: first },
      }),
    });
    const row = page.locator(`[id="message:${first.messageId}"]`);
    const editor = row.locator('[data-live-block-editor="edit"]');
    await expect(editor).toBeVisible();
    const body = "Unpublished text from another person";
    send({
      type: "channel_live_block_draft", channelId: E2E_CHANNEL.id,
      draft: {
        actor: { kind: "user", id: "peer", name: "Peer" }, active: true,
        mode: "edit", draftId: "peer-edit", blockId: first.messageId,
        body, caretOffset: body.length, updatedAt: Date.now(), expiresAt: Date.now() + 15_000,
      },
    });
    await expect(row).toContainText(body);
    const clickText = () => row.locator(".rich-message").click({ position: { x: 9, y: 15 } });
    await clickText();
    await expect(editor).toBeFocused();
    expect(await draftValue(editor)).toBe(first.body);
    const other = page.locator('[id="message:preview-2"]');
    await other.locator(".rich-message").click();
    await expect(other.locator('[data-live-block-editor="edit"]')).toBeFocused();
    await expect(row).toContainText(body);
    expect(await fixtureRequestRecords(page, "preview-patch")).toEqual([]);
    await clickText();
    await expect(editor).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(" local");
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect.poll(() => fixtureRequestBodies(page, "preview-patch")).toContainEqual(
      expect.objectContaining({ body: "Saved text local", baseBody: first.body }),
    );
    for (const patch of await fixtureRequestBodies(page, "preview-patch")) {
      expect(patch.body).toBe("Saved text local");
    }
  });

  test("click-in/blur with non-canonical Markdown sends zero PATCH, boundary ArrowUp/ArrowDown/Backspace never zombies editor, and own-block Backspace merges without duplicate or stale overwrite", async ({ page }) => {
    const space = workingAgentsSpace(1, "live", { focusedInstances: 1 });
    const rawHistory = channelHistory(2, "edge", (row) => (
      row === 1
        ? "__加粗标题__ 与 *星号强调*"
        : "第二段可合并正文"
    ));
    const firstId = rawHistory[0]!.messageId;
    const secondId = rawHistory[1]!.messageId;

    await openWorkingAgentsSpace(page, space, rawHistory, "第二段可合并正文", {
      fixtures: async () => {
        await fixtureRule(page, {
          id: "track-b2-patch-first",
          pattern: new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/${firstId}(?:\\?.*)?$`, "u"),
          method: "PATCH",
          responder: { kind: "messageEdit", message: rawHistory[0]! },
        });
        await fixtureJson(
          page,
          "track-b2-recall-second",
          new RegExp(`/api/xmatrix/channels/${E2E_CHANNEL.id}/messages/${secondId}(?:\\?.*)?$`, "u"),
          {
            message: {
              ...rawHistory[1],
              recalledAt: new Date().toISOString(),
            },
          },
          { method: "DELETE" },
        );
      },
    });

    const firstRow = page.locator(`[id="message:${firstId}"]`);
    const secondRow = page.locator(`[id="message:${secondId}"]`);

    // 1. Click into non-canonical Markdown (`__加粗标题__`) and blur without typing -> ZERO PATCH sent!
    await firstRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
    await expect(firstRow.locator('[data-live-block-editor="edit"][data-live-block-focused="true"]')).toBeVisible();
    await page.locator("header, main").first().click({ position: { x: 10, y: 10 } });
    await expect(firstRow.locator('[data-live-block-editor="edit"][data-live-block-focused="true"]')).toHaveCount(0);
    await page.waitForTimeout(200);
    expect((await fixtureRequestBodies(page, "track-b2-patch-first")).length).toBe(0);

    // 2. First block boundary ArrowUp + Backspace at start must NOT zombie the editor: subsequent typing still commits!
    await firstRow.locator(".rich-message").click({ position: { x: 4, y: 12 } });
    await expect(firstRow.locator('[data-live-block-editor="edit"]')).toBeVisible();
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press("ArrowLeft");
    }
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("End");
    await page.keyboard.type(" 首块不僵尸");
    await expect.poll(async () => {
      const patches = await fixtureRequestBodies(page, "track-b2-patch-first") as Array<Record<string, unknown>>;
      return patches.some((p) => p.notifyAgents === true && String(p.body).includes("首块不僵尸"));
    }, {
      timeout: 8_000,
    }).toBe(true);
    const firstPatch = (await fixtureRequestBodies(page, "track-b2-patch-first") as Array<Record<string, unknown>>)
      .find((p) => p.notifyAgents === true && String(p.body).includes("首块不僵尸"))!;
    expect(String(firstPatch.body)).toContain("首块不僵尸");
    expect(firstPatch.notifyAgents).toBe(true);

    // 3. Last block boundary ArrowDown must NOT zombie; start-of-block Backspace on own block merges cleanly into first block,
    //    recalls second block, and keeps merged text live in first block's editor (no stale prev.body overwrite).
    await secondRow.locator(".rich-message").click({ position: { x: 12, y: 12 } });
    const secondEditor = secondRow.locator('[data-live-block-editor="edit"]');
    await expect(secondEditor).toBeVisible();
    await expect(secondEditor).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await expect(secondEditor).toBeFocused();
    // Pin the merge boundary independently of glyph widths and native keymaps.
    await setDraftSelection(secondEditor, 0);
    await page.keyboard.press("Backspace");

    await expect.poll(async () => (await fixtureRequestRecords(page, "track-b2-recall-second")).length, {
      timeout: 5_000,
    }).toBe(1);
    await expect.poll(async () => {
      const patches = await fixtureRequestBodies(page, "track-b2-patch-first") as Array<Record<string, unknown>>;
      return patches.some((p) => String(p.body).includes("第二段可合并正文"));
    }, {
      timeout: 5_000,
    }).toBe(true);
    const mergedPatch = (await fixtureRequestBodies(page, "track-b2-patch-first") as Array<Record<string, unknown>>)
      .find((p) => String(p.body).includes("第二段可合并正文"))!;
    expect(mergedPatch.body).toBe(`${firstPatch.body}\n${rawHistory[1]!.body}`);

    // Newly focused first block editor must already hold the merged text (not stale pre-merge body) and keep saving edits!
    const reopenedFirstEditor = firstRow.locator('[data-live-block-editor="edit"]');
    await expect(reopenedFirstEditor).toBeVisible();
    await expect(reopenedFirstEditor).toContainText("第二段可合并正文");
    await expect(reopenedFirstEditor).toBeFocused();
    const mergedDraft = await draftValue(reopenedFirstEditor);
    expect(mergedDraft).toMatch(/第二段可合并正文$/u);
    await setDraftSelection(reopenedFirstEditor, mergedDraft!.length);
    await page.keyboard.type(" 继续写");
    await page.keyboard.press("ControlOrMeta+Enter");

    await expect.poll(async () => {
      const patches = await fixtureRequestBodies(page, "track-b2-patch-first");
      return patches.length >= 3 && String(patches[patches.length - 1]?.body ?? "").includes("第二段可合并正文 继续写");
    }, {
      timeout: 5_000,
    }).toBe(true);
    const patches = await fixtureRequestBodies(page, "track-b2-patch-first");
    const continuedPatch = patches[patches.length - 1] as Record<string, unknown>;
    expect(String(continuedPatch.body)).toBe(mergedDraft + " 继续写");
  });

  test("edit mode matches view mode 1:1 across headings, lists, quotes, code, tables, links, and @mentions with <= 2px height delta and zero syntax markers", async ({ page }) => {
    const space = workingAgentsSpace(1, "live", { focusedInstances: 1 });
    const richBody = [
      "## 实时共编对齐方案",
      "",
      "为什么 **PR CI** 没拦住：`tier == 'fast'` 与 [查看详情](https://example.com/pr/2524) 以及 @agent0:1 在读写切换时都应保持一致。",
      "",
      "- 无序列表第一条",
      "- 无序列表第二条",
      "",
      "1. 有序列表第一条",
      "2. 有序列表第二条",
      "",
      "> 编辑态和查看态共享同一张纸的排版，点击后除了光标不应有任何跳动。",
      "",
      "```ts",
      "const viewEditParity = true;",
      "```",
      "",
      "| 维度 | 查看态 | 编辑态 |",
      "| --- | --- | --- |",
      "| 标题与列表 | 一致 | 一致 |",
    ].join("\n");
    const history = channelHistory(1, "parity", () => richBody);
    const blockId = history[0]!.messageId;

    await openWorkingAgentsSpace(page, space, history, "实时共编对齐方案");
    const row = page.locator(`[id="message:${blockId}"]`);
    const readContainer = row.locator(".rich-message");
    await expect(readContainer).toBeVisible();
    // Wait for the desktop Collaborators rail and webfonts to settle so column width
    // and glyph metrics cannot shift between view and edit measurements.
    await expect(page.getByRole("complementary", { name: "Channel details" })).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts?.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });

    const measureStyles = async (selectorRoot: string) =>
      page.evaluate((rootSel) => {
        const root = document.querySelector<HTMLElement>(rootSel);
        if (!root) throw new Error(`missing root ${rootSel}`);
        const pick = (sel: string, props: readonly string[]) => {
          const el = root.querySelector<HTMLElement>(sel);
          if (!el) throw new Error(`missing ${sel} in ${rootSel}`);
          const cs = getComputedStyle(el);
          return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
        };
        const mentionEl = root.querySelector<HTMLElement>(".app-mention-chip");
        if (!mentionEl) throw new Error(`missing .app-mention-chip in ${rootSel}`);
        // In edit mode, the leading avatar widget (`.app-composer-chip-lead`) owns
        // the pill's left cap (`border-top-left-radius` + `padding-left`) and joins
        // seamlessly onto `.app-mention-chip` so the combined pill matches Read mode.
        const leadEl = mentionEl.previousElementSibling?.classList.contains("app-composer-chip-lead")
          ? (mentionEl.previousElementSibling as HTMLElement)
          : null;
        const mentionStyle = getComputedStyle(mentionEl);
        const leftCapStyle = leadEl ? getComputedStyle(leadEl) : mentionStyle;
        const mention = {
          color: mentionStyle.getPropertyValue("color"),
          "background-color": mentionStyle.getPropertyValue("background-color"),
          "font-weight": mentionStyle.getPropertyValue("font-weight"),
          "border-top-left-radius": leftCapStyle.getPropertyValue("border-top-left-radius"),
          "border-top-right-radius": mentionStyle.getPropertyValue("border-top-right-radius"),
          "padding-left": leftCapStyle.getPropertyValue("padding-left"),
          "padding-right": mentionStyle.getPropertyValue("padding-right"),
        };
        const codeContainerSel = root.querySelector(".message-code-block") ? ".message-code-block" : "pre";
        return {
          height: root.getBoundingClientRect().height,
          h2: pick("h2", ["font-size", "font-weight", "line-height", "margin-top"]),
          p: pick("p", ["font-size", "line-height", "margin-top"]),
          strong: pick("strong", ["font-weight"]),
          inlineCode: pick("p code", ["font-size", "background-color", "border-radius", "padding-left", "padding-right"]),
          link: pick("a", ["color", "font-weight", "text-decoration-line"]),
          mention,
          ul: pick("ul", ["list-style-type", "padding-left", "margin-top"]),
          ol: pick("ol", ["list-style-type", "padding-left", "margin-top"]),
          blockquote: pick("blockquote", ["background-color", "border-radius", "padding-left", "padding-top", "margin-top"]),
          codeBlock: pick(codeContainerSel, ["background-color", "border-radius", "margin-top"]),
          th: pick("th", ["font-size", "font-weight", "color", "border-bottom-width", "padding-top", "padding-bottom"]),
          td: pick("td", ["border-bottom-width", "padding-top", "padding-bottom"]),
        };
      }, selectorRoot);

    const viewMetrics = await measureStyles(`[id="message:${blockId}"] .rich-message`);
    if (process.env.TRACK_B2_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.TRACK_B2_SCREENSHOT_DIR}/parity-01-view-1280.png` });
    }

    // Click straight onto bold text inside the rich block: must enter edit mode without popping `**` or changing layout.
    await row.locator("strong").click();
    const editor = row.locator('[data-live-block-editor="edit"]');
    await expect(editor).toBeVisible();
    await expect(row.locator(".page-md-syntax")).toHaveCount(0);

    const editMetrics = await measureStyles(`[id="message:${blockId}"] [data-live-block-editor="edit"]`);
    if (process.env.TRACK_B2_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.TRACK_B2_SCREENSHOT_DIR}/parity-02-edit-1280.png` });
    }

    expect(Math.abs(editMetrics.height - viewMetrics.height)).toBeLessThanOrEqual(2);
    expect(editMetrics.h2).toEqual(viewMetrics.h2);
    expect(editMetrics.p).toEqual(viewMetrics.p);
    expect(editMetrics.strong).toEqual(viewMetrics.strong);
    expect(editMetrics.inlineCode).toEqual(viewMetrics.inlineCode);
    expect(editMetrics.link).toEqual(viewMetrics.link);
    expect(editMetrics.mention).toEqual(viewMetrics.mention);
    expect(editMetrics.ul).toEqual(viewMetrics.ul);
    expect(editMetrics.ol).toEqual(viewMetrics.ol);
    expect(editMetrics.blockquote).toEqual(viewMetrics.blockquote);
    expect(editMetrics.codeBlock).toEqual(viewMetrics.codeBlock);
    expect(editMetrics.th).toEqual(viewMetrics.th);
    expect(editMetrics.td).toEqual(viewMetrics.td);
  });
  test("single click switches directly from an open block editor to another block below and reopens the tail input below the last line", async ({ page }) => {
    const space = workingAgentsSpace(1, "live", { focusedInstances: 1 });
    const rawHistory = channelHistory(2, "switch", (row) => (
      row === 1
        ? "第一段内容，用来验证切换编辑块时单次点击生效。"
        : "第二段内容，位于第一段下方。"
    ));
    const firstId = rawHistory[0]!.messageId;
    const secondId = rawHistory[1]!.messageId;

    await openWorkingAgentsSpace(page, space, rawHistory, "第二段内容");

    const firstRow = page.locator(`[id="message:${firstId}"]`);
    const secondRow = page.locator(`[id="message:${secondId}"]`);

    // 1. Open block 1 in edit mode (mounts its Photo / Video toolbar row).
    await firstRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
    await expect(firstRow.locator('[data-live-block-editor="edit"]')).toBeVisible();

    // 2. Single-click block 2 below it (simulating a realistic mouse hold >0ms between mousedown and mouseup).
    await secondRow.locator(".rich-message").click({ position: { x: 40, y: 12 }, delay: 60 });
    await expect(secondRow.locator('[data-live-block-editor="edit"][data-live-block-focused="true"]')).toBeVisible();
    await expect(firstRow.locator('[data-live-block-editor="edit"][data-live-block-focused="true"]')).toHaveCount(0);

    // 3. Single-click the tail area below the last block while the last block is still focused:
    //    blurs the block and opens the tail input box in one click.
    const tailTrigger = page.locator(".app-message-timeline [data-testid='document-tail-trigger']");
    await tailTrigger.click({ delay: 60 });
    const tailEditor = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor="insert"]');
    await expect(tailEditor).toBeVisible();
    await expect(tailEditor).toBeFocused();
    await expect(secondRow.locator('[data-live-block-editor="edit"][data-live-block-focused="true"]')).toHaveCount(0);

    // 4. After closing the tail input box via Escape, clicking open space below the last line reopens it in one click.
    await page.keyboard.press("Escape");
    await expect(tailEditor).toHaveCount(0);
    await expect(tailTrigger).toBeVisible();
    await tailTrigger.click({ position: { x: 40, y: 40 } });
    await expect(tailEditor).toBeVisible();
    await expect(tailEditor).toBeFocused();
  });

  test("clicking a block to edit has 0px height jump, renders inline attachment images cleanly, opens fenced code on Enter, and toggles task checkboxes in one click", async ({ page }) => {
    const space = workingAgentsSpace(1, "live", { focusedInstances: 1 });
    const RED = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
    const baseHistory = channelHistory(3, "wysiwyg", (row) => (
      row === 1
        ? "Zero shift WYSIWYG edit block."
        : row === 2
          ? "- [ ] Toggle me in place"
          : "See image:\n\n![red.png](attachment:1)"
    ));
    const rawHistory = [
      baseHistory[0]!,
      baseHistory[1]!,
      {
        ...baseHistory[2]!,
        attachments: [
          {
            id: "att-red-1",
            kind: "image",
            name: "red.png",
            mimeType: "image/png",
            size: 68,
            dataUrl: `data:image/png;base64,${RED}`,
          },
        ],
      },
    ];
    const firstId = rawHistory[0]!.messageId;
    const secondId = rawHistory[1]!.messageId;
    const thirdId = rawHistory[2]!.messageId;

    await openWorkingAgentsSpace(page, space, rawHistory, "See image");
    await fixtureJson(
      page,
      "task-toggle-patch",
      `**/api/xmatrix/channels/*/messages/${secondId}`,
      {
        message: {
          ...rawHistory[1],
          body: "- [x] Toggle me in place",
          entityVersion: 2,
        },
      },
      { method: "PATCH" },
    );

    // 1. 0px vertical shift when clicking a block into edit mode (no Photo/Video row underneath).
    const firstRow = page.locator(`[id="message:${firstId}"]`);
    const secondRow = page.locator(`[id="message:${secondId}"]`);
    const secondTopBefore = (await secondRow.boundingBox())!.y;
    await firstRow.locator(".rich-message").click({ position: { x: 40, y: 12 } });
    await expect(firstRow.locator('[data-live-block-editor="edit"]')).toBeVisible();
    await expect(firstRow.getByTestId("live-block-attach-button")).toHaveCount(0);
    const secondTopAfter = (await secondRow.boundingBox())!.y;
    expect(Math.abs(secondTopAfter - secondTopBefore)).toBeLessThanOrEqual(2);

    // 1b. Local human editing renders the same pure solid 2.5px bar + 24px concentric avatar pill as AI.
    const localCursor = firstRow.locator('[data-local-human-cursor="true"]');
    const localBar = localCursor.locator('[data-local-human-cursor-bar="true"]');
    const localFlag = localCursor.locator('[data-local-human-cursor-flag="true"]');
    await expect(localCursor).toBeVisible();
    await expect(localBar).toBeVisible();
    await expect(localFlag).toBeVisible();
    await expect(firstRow.locator('[data-live-block-editor="edit"][data-local-human-caret="true"]')).toHaveCount(1);

    // Measure after the caret has reached the actual end of the text, not mid-glide.
    const moveTo = async (key: "Home" | "End") => {
      await page.keyboard.press(key);
      await expect.poll(() => localBar.evaluate((bar, key) => {
        const range = document.createRange();
        range.selectNodeContents(bar.closest("[data-local-human-cursor]")!.parentElement!.querySelector("p")!);
        const text = range.getBoundingClientRect();
        return Math.abs(bar.getBoundingClientRect().left - (key === "Home" ? text.left : text.right));
      }, key)).toBeLessThan(2);
      await expect(localCursor).toHaveAttribute("data-local-human-cursor-placement", "above");
    };
    await moveTo("End");
    const localGeom = await localCursor.evaluate((root) => {
      const bar = root.querySelector<HTMLElement>('[data-local-human-cursor-bar="true"]')!;
      const flag = root.querySelector<HTMLElement>('[data-local-human-cursor-flag="true"]')!;
      const avatar = flag.firstElementChild as HTMLElement;
      const barBox = bar.getBoundingClientRect();
      const flagBox = flag.getBoundingClientRect();
      const avatarBox = avatar.getBoundingClientRect();
      const radius = flagBox.height / 2;
      return {
        rise: (barBox.top + barBox.bottom - flagBox.top - flagBox.bottom) / 2,
        halfLine: parseFloat(getComputedStyle(root.parentElement!.querySelector("p")!).lineHeight) / 2,
        barWidth: barBox.width,
        flagHeight: flagBox.height,
        flagColor: getComputedStyle(flag).color,
        avatarWidth: avatarBox.width,
        avatarHeight: avatarBox.height,
        dx: Math.abs((avatarBox.left + avatarBox.width / 2) - (flagBox.left + radius)),
        dy: Math.abs((avatarBox.top + avatarBox.height / 2) - (flagBox.top + radius)),
      };
    });
    expect(Math.abs(localGeom.rise - localGeom.halfLine)).toBeLessThan(1);
    expect(localGeom.barWidth).toBeGreaterThanOrEqual(2);
    expect(localGeom.barWidth).toBeLessThanOrEqual(3);
    expect(Math.abs(localGeom.flagHeight - 24)).toBeLessThanOrEqual(1);
    expect(localGeom.flagColor).toBe("rgb(255, 255, 255)");
    expect(Math.abs(localGeom.avatarWidth - 20)).toBeLessThanOrEqual(1);
    expect(Math.abs(localGeom.avatarHeight - 20)).toBeLessThanOrEqual(1);
    expect(localGeom.dx).toBeLessThanOrEqual(0.75);
    expect(localGeom.dy).toBeLessThanOrEqual(0.75);

    await expectCursorHover(localFlag, () => moveTo("Home"));
    await page.mouse.move(0, 0);

    // 2. Typing ```ts + Enter opens a real code block inside LiveBlockEditor.
    await moveTo("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("```ts");
    await page.keyboard.press("Enter");
    await expect(firstRow.locator('[data-live-block-editor="edit"] pre[data-language="ts"]')).toHaveCount(1);
    await page.keyboard.press("Escape");

    // 3. Clicking a task checkbox toggles it in-place with 1 click without opening edit mode.
    await secondRow.locator("[data-task-checkbox]").click();
    await expect.poll(() => fixtureRequestBodies(page, "task-toggle-patch")).toEqual([
      expect.objectContaining({ body: "- [x] Toggle me in place" }),
    ]);

    // 4. Clicking a block with an existing ![red.png](attachment:1) renders the resolved image (not broken src).
    const imageRow = page.locator(`[id="message:${thirdId}"]`);
    await imageRow.locator(".rich-message p").first().click({ position: { x: 20, y: 10 } });
    const imgEditor = imageRow.locator('[data-live-block-editor="edit"]');
    await expect(imgEditor).toBeVisible();
    const inlineImg = imgEditor.locator('[data-testid="live-block-portal-attachment"] img, [data-testid="live-block-inline-image"] img');
    await expect(inlineImg).toHaveCount(1);
    await expect(inlineImg).toHaveAttribute("src", /^data:image\/png;base64,/u);
  });
});

test.describe("Track B2 mobile single-tap borderless editing", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("single tap enters the borderless editor directly at 390px without an action bar or horizontal overflow", async ({ page }) => {
    const space = workingAgentsSpace(1, "live", { focusedInstances: 1 });
    const history = channelHistory(2, "mob", (row) => (
      row === 1
        ? "移动端第一段：单点直接编辑，不出操作条。"
        : "移动端第二段：单点进入无边框编辑。"
    ));
    const targetId = history[1]!.messageId;

    await openWorkingAgentsSpace(page, space, history, "移动端第二段");
    const row = page.locator(`[id="message:${targetId}"]`);

    // A single tap enters borderless inline editing with no action bar and zero horizontal overflow.
    await row.locator(".rich-message").click();
    await expect(row.getByTestId("mobile-block-provenance")).toHaveCount(0);
    await expect(row.getByRole("toolbar", { name: "Message actions" })).toHaveCount(0);
    await expect(row.locator('[data-live-block-editor="edit"]')).toBeVisible();
    await expect(row.locator('[data-local-human-cursor-flag="true"]')).toBeHidden();
    await expect(row.locator('[data-live-block-editor="edit"][data-local-human-caret="true"]')).toHaveCount(0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    if (process.env.TRACK_B2_SCREENSHOT_DIR) {
      await page.screenshot({ path: `${process.env.TRACK_B2_SCREENSHOT_DIR}/track-b2-mobile-390.png` });
    }
  });
});
