import { expect, test } from "./fixtures";
import { channelHistory, expectCursorHover, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import { conversationOpened, E2E_CHANNEL } from "./workspace-fixtures";

for (const width of [390, 1360]) {
  test.describe(`Channel collaboration at ${width}px`, () => {
    test.use({ viewport: { width, height: 852 }, isMobile: width < 600, hasTouch: width < 600 });

    test("a changing tool name floats half a line up without moving text or the viewport", async ({ page }) => {
      const space = workingAgentsSpace(1, "geometry");
      const actor = space.agents[0]!.instances[0]!;
      const history = channelHistory(40, "lines", (row) =>
        row === 38 ? "保留沿河的步道。" : row === 39 ? "在桥下集合，沿着河往东走。" :
        row === 40 ? "下一站是旧书店。" : `第${row}站，老城里有几条值得绕路的小巷。`.repeat(3));
      const send = await openWorkingAgentsSpace(page, space, history, "下一站是旧书店。");
      const row = page.locator('[id="message:lines-38"]');
      await conversationOpened(page);
      await expect(row).toBeInViewport();
      await page.evaluate(() => document.fonts.ready);
      const setActivity = (verb: string, object?: string) => send({
        type: "working_presence", channelId: E2E_CHANNEL.id, record: {
          actor: { kind: "agent", id: actor.id, name: actor.label },
          blockId: verb === "idle" ? undefined : "lines-38", verb, object, since: Date.now(),
        },
      });
      const flag = row.locator("[data-working-cursor-flag]");
      // Sampling every frame catches a one-frame jump hidden by a later bottom correction.
      const capture = await row.evaluateHandle(async (el) => {
        const root = el.closest(".app-message-timeline")!;
        const next = document.getElementById("message:lines-39")!;
        const start = () => [el.getBoundingClientRect().height, next.getBoundingClientRect().top, root.scrollTop];
        // Virtuoso replaces its estimated row heights on opening. Start
        // only after the list has settled at the bottom for several frames.
        let initial = start();
        let stable = 0;
        for (let i = 0; i < 120 && stable < 5; i++) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          const current = start();
          stable = current.every((v, n) => v === initial[n])
            && root.scrollHeight - root.clientHeight - root.scrollTop <= 1 ? stable + 1 : 0;
          initial = current;
        }
        if (stable < 5) throw new Error("Channel did not settle at the bottom");
        let frame = 0;
        let drift = 0;
        const sample = () => {
          drift = Math.max(drift, ...start().map((v, i) => Math.abs(v - initial[i]!)));
          frame = requestAnimationFrame(sample);
        };
        sample();
        return () => { cancelAnimationFrame(frame); return drift; };
      });
      setActivity("thinking");
      const detail = "正在核对步行路线与开放时间";
      setActivity("tool", detail.repeat(3));
      // The label text can update mid-glide. Measure the resting caret so both
      // pointer moves and the press assertion use the same screen position.
      await expect(row.locator("[data-working-cursor-caret]")).toHaveCSS("transform", "none");
      if (width > 600) {
        await expect(flag).toContainText(detail);
        const metrics = await flag.evaluate((el) => {
          const line = el.closest("p")!;
          const mark = line.querySelector(".ProseMirror-yjs-cursor")!.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          const bounds = el.closest("[data-message-row-content]")!.getBoundingClientRect();
          return {
            centerX: box.left + box.width / 2,
            centerY: box.top + box.height / 2,
            rise: (mark.top + mark.bottom - box.top - box.bottom) / 2,
            half: parseFloat(getComputedStyle(line).lineHeight) / 2,
            inside: box.left >= bounds.left - 0.5 && box.right <= bounds.right + 0.5,
          };
        });
        expect(Math.abs(metrics.rise - metrics.half)).toBeLessThan(1);
        expect(metrics.inside).toBe(true);
        await expectCursorHover(flag, () => page.mouse.move(0, 0));
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.mouse.move(metrics.centerX, metrics.centerY);
        await expect(flag).toHaveCSS("transition-duration", "0s");
        await expect(flag).toHaveCSS("opacity", "0.5");
        await page.mouse.down();
        await expect(flag).toHaveCSS("opacity", "0.5");
        const pressed = (await flag.boundingBox())!;
        expect(Math.abs(pressed.y + pressed.height / 2 - metrics.centerY)).toBeLessThan(1);
        await page.mouse.up();
      } else {
        // Mobile (<= 767px): prose renders ONLY the pure caret bar (floating flag hidden);
        // the collaborator's flat avatar tracks the caret's Y in the fixed-X right column.
        await expect(flag).toBeHidden();
        const railBtn = page.getByTestId("mobile-cursor-rail").locator(`[data-mobile-cursor-rail-actor="agent:${actor.id}"]`);
        await expect(railBtn).toBeVisible();
        await expect(railBtn).toHaveAttribute("data-mobile-cursor-rail-direction", "in");
        const alignment = await page.evaluate((actorId) => {
          const caret = document.querySelector<HTMLElement>(`[data-cursor-actor-key="agent:${actorId}"]`);
          const av = document.querySelector<HTMLElement>(`[data-mobile-cursor-rail-actor="agent:${actorId}"]`);
          if (!caret || !av) return null;
          const cRect = caret.getBoundingClientRect();
          const aRect = av.getBoundingClientRect();
          const cMid = cRect.top + cRect.height / 2;
          const aMid = aRect.top + aRect.height / 2;
          return { dy: Math.abs(cMid - aMid), shadow: getComputedStyle(av).boxShadow };
        }, actor.id);
        expect(alignment).not.toBeNull();
        expect(alignment!.dy).toBeLessThan(8);
        expect(alignment!.shadow).toBe("none");
        await railBtn.tap();
      }
      const details = page.getByTestId("cursor-instance-popover");
      await expect(details).toBeVisible();
      if (width <= 600) {
        const ear = page.getByTestId("cursor-popover-paper-ear");
        await expect(ear).toBeVisible();
        await expect(row.locator(`[data-cursor-actor-key="agent:${actor.id}"]`)).toHaveAttribute("data-mobile-cursor-focused", "true");
      }
      await page.keyboard.press("Escape");
      await expect(details).toHaveCount(0);
      setActivity("idle");
      await expect(flag).toHaveCount(0);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect(await capture.evaluate(finish => finish())).toBe(0);
      await capture.dispose();
    });

    test("crowded cursors stay inside inline comment boxes and main prose width", async ({ page }) => {
      const space = workingAgentsSpace(2, "crowded-bounds", { focusedInstances: 2 });
      const first = space.agents[0]!.instances[0]!;
      const second = space.agents[1]!.instances[0]!;
      const hostBody = "保留沿河的步道，在桥下集合。";
      const quote = "沿河的步道";
      const quoteStart = hostBody.indexOf(quote);
      const quoteEnd = quoteStart + quote.length;
      const baseHistory = channelHistory(2, "crowd", (row) =>
        row === 1 ? hostBody : "下一站确认路线。");
      const commentTime = new Date(Date.parse(baseHistory[1]!.sentAt) + 500).toISOString();
      const history = [
        baseHistory[0]!,
        {
          ...baseHistory[0]!,
          messageId: "crowd-comment-1",
          sequence: 3,
          parentMessageId: "crowd-1",
          sentAt: commentTime,
          body: `\`\`\`comment\ntarget: crowd-1\nquote: ${quote}\nrange: ${quoteStart}:${quoteEnd}\n\`\`\`\n数，不能传旧快照。再用编译失败用例验证这些绕法确实写不出来。`,
        },
        { ...baseHistory[1]!, sequence: 4 },
      ];
      const send = await openWorkingAgentsSpace(page, space, history, "下一站确认路线。");
      await conversationOpened(page);
      await page.evaluate(() => document.fonts.ready);

      const row = page.locator('[id="message:crowd-1"]');
      const commentCard = row.locator('[data-comment-card-id="crowd-comment-1"]');
      await expect(commentCard).toBeVisible();

      const longStatusA = '/bin/bash -lc "python3 - <<\'PY\' from pathlib import Path; verify_snapshot_rules()"';
      const longStatusB = "等待 88921dd / 9be9173 发布列车完成并校验线上回归";
      const sendBoth = (blockId: string) => {
        const now = Date.now();
        send({
          type: "working_presence",
          channelId: E2E_CHANNEL.id,
          record: {
            actor: { kind: "agent", id: first.id, name: first.label },
            blockId,
            verb: "tool",
            object: longStatusA,
            since: now - 3_000,
          },
        });
        send({
          type: "working_presence",
          channelId: E2E_CHANNEL.id,
          record: {
            actor: { kind: "agent", id: second.id, name: second.label },
            blockId,
            verb: "tool",
            object: longStatusB,
            since: now - 1_000,
          },
        });
      };

      // 1. Inside the inline comment card: desktop compresses crowded pills; mobile stacks
      //    both avatars vertically in the fixed-X right column while hiding inline flags.
      sendBoth("crowd-comment-1");
      if (width > 600) {
        const commentFlags = commentCard.locator("[data-working-cursor-flag]");
        await expect(commentFlags).toHaveCount(2);
        await expect.poll(async () => commentCard.evaluate((card) => {
          const cardRect = card.getBoundingClientRect();
          const flags = Array.from(card.querySelectorAll<HTMLElement>("[data-working-cursor-flag]"))
            .map((el) => el.getBoundingClientRect())
            .sort((a, b) => a.left - b.left);
          if (flags.length !== 2) return null;
          return {
            insideLeft: flags[0]!.left >= cardRect.left - 0.5,
            insideRight: flags[1]!.right <= cardRect.right + 0.5,
            separated: flags[1]!.left - flags[0]!.right >= 4,
            cardWidth: cardRect.width,
          };
        })).toEqual(expect.objectContaining({ insideLeft: true, insideRight: true, separated: true }));

        // 2. On main prose: both crowded pills must compress and stay inside the prose column width.
        sendBoth("crowd-1");
        const proseFlags = row.locator("[data-message-row-content] > .relative > [data-message-body] [data-working-cursor-flag], [data-message-row-content] [data-working-cursor-flag]");
        await expect.poll(async () => row.evaluate((host) => {
          const prose = host.querySelector<HTMLElement>("[data-message-row-content]");
          const timeline = host.closest<HTMLElement>(".app-message-timeline");
          if (!prose || !timeline) return null;
          const flags = Array.from(prose.querySelectorAll<HTMLElement>("[data-working-cursor-flag]"))
            .filter((el) => !el.closest("[data-reduction-request-card]"))
            .map((el) => el.getBoundingClientRect())
            .sort((a, b) => a.left - b.left);
          if (flags.length !== 2) return null;
          const proseRect = prose.getBoundingClientRect();
          const timelineRect = timeline.getBoundingClientRect();
          return {
            insideLeft: flags[0]!.left >= proseRect.left - 0.5,
            insideRight: flags[1]!.right <= proseRect.right + 0.5,
            separated: flags[1]!.left - flags[0]!.right >= 4,
            proseNarrowerThanTimeline: proseRect.width < timelineRect.width - 16,
          };
        })).toEqual({
          insideLeft: true,
          insideRight: true,
          separated: true,
          proseNarrowerThanTimeline: true,
        });
        expect(await proseFlags.count()).toBeGreaterThanOrEqual(2);
      } else {
        sendBoth("crowd-1");
        const rail = page.getByTestId("mobile-cursor-rail");
        const railAvatars = rail.locator("[data-mobile-cursor-rail-actor]");
        await expect(railAvatars).toHaveCount(2);
        await expect(row.locator("[data-working-cursor-flag]").first()).toBeHidden();
        await expect.poll(async () => rail.evaluate((railEl) => {
          const boxes = Array.from(railEl.querySelectorAll<HTMLElement>("[data-mobile-cursor-rail-actor]"))
            .map((el) => el.getBoundingClientRect())
            .sort((a, b) => a.top - b.top);
          if (boxes.length !== 2) return null;
          return {
            sameColumnX: Math.abs(boxes[0]!.left - boxes[1]!.left) < 1,
            verticallySeparated: boxes[1]!.top - boxes[0]!.bottom >= 0,
            withinViewport: boxes[1]!.right <= window.innerWidth,
          };
        })).toEqual({
          sameColumnX: true,
          verticallySeparated: true,
          withinViewport: true,
        });

        // 3. Remote human collaborator (in-comment and in-block) also tracks on the same
        //    fixed-X right rail, keeps inline pills hidden, and opens the flat paper popover.
        send({
          type: "working_presence",
          channelId: E2E_CHANNEL.id,
          record: {
            actor: { kind: "user", id: "user-mobile-peer", name: "Alice" },
            blockId: "crowd-comment-1",
            verb: "editing",
            since: Date.now() - 500,
          },
        });
        const humanAvatar = rail.locator('[data-mobile-cursor-rail-actor="user:user-mobile-peer"]');
        await expect(humanAvatar).toBeVisible();
        await expect(commentCard.locator("[data-working-cursor-flag]").first()).toBeHidden();
        await humanAvatar.click();
        const humanPopover = page.getByTestId("cursor-instance-popover");
        await expect(humanPopover).toBeVisible();
        await expect(humanPopover).toContainText("Alice");
        await expect(page.getByTestId("cursor-popover-paper-ear")).toBeVisible();
        await expect(humanPopover.getByRole("button", { name: "Profile" })).toBeVisible();
      }
    });
  });
}

test.describe("Desktop editing with a collaborator", () => {
  test.use({ viewport: { width: 1150, height: 780 }, isMobile: false, hasTouch: false });

  test("wrapped text stays clickable and editable underneath a long tool status", async ({ page }) => {
    const space = workingAgentsSpace(2, "wrapped", { focusedInstances: 2 });
    const actor = space.agents[0]!.instances[0]!;
    const body = "镜头缩放和双手分开，靠近时会改变取景。".repeat(4);
    const history = channelHistory(3, "wrap", row => row === 2 ? body : `段落${row}`);
    const send = await openWorkingAgentsSpace(page, space, history, "段落3");
    await conversationOpened(page);
    const row = page.locator('[id="message:wrap-2"]');
    const flags = row.locator("[data-working-cursor-flag]");
    const flag = flags.filter({ hasText: actor.label });
    await expect(page.locator("[data-working-cursor-flag]").first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const detail = "正在核对镜头缩放位置和双手间距的详细变化";
    send({
      type: "working_presence", channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: actor.id, name: actor.label },
        blockId: "wrap-2", verb: "tool", object: detail.repeat(3), since: Date.now(),
      },
    });
    await expect(flag).toContainText(detail);
    await expect(row.locator("[data-working-cursor-caret]")).toHaveCSS("transform", "none");
    const paragraph = row.locator("p").first();
    const point = await paragraph.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el.firstChild!);
      const lines = range.getClientRects();
      const last = lines[lines.length - 1]!;
      return { lines: lines.length, x: last.right - 48, y: last.top + 2 };
    });
    expect(point.lines).toBeGreaterThan(1);
    const clearOfText = () => flag.evaluate(el => {
      const prose = el.closest("p")!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return box.left >= prose.right && box.right <= window.innerWidth;
    });
    await expect.poll(clearOfText).toBe(true);
    await page.mouse.click(point.x, point.y);
    await expect(row.locator('[data-live-block-editor="edit"]')).toBeFocused();
    await expect(page.getByTestId("cursor-instance-popover")).toHaveCount(0);
    await expect(row.locator("[data-local-human-cursor-bar]")).toBeVisible();
    await expect(row.locator("[data-local-human-cursor-flag]")).toBeHidden();
    await page.keyboard.insertText("调整");
    await expect(paragraph).toContainText("调整");
    await expect.poll(clearOfText).toBe(true);

    const peer = space.agents[1]!.instances[0]!;
    send({
      type: "working_presence", channelId: E2E_CHANNEL.id,
      record: {
        actor: { kind: "agent", id: peer.id, name: peer.label },
        blockId: "wrap-2", verb: "thinking", since: Date.now(),
      },
    });
    await expect(flags).toHaveCount(2);
    await expect.poll(() => flags.evaluateAll(els => {
      const [a, b] = els.map(el => el.getBoundingClientRect()).sort((a, b) => a.top - b.top);
      return !!a && !!b && Math.abs(a.left - b.left) < 1 && b.top >= a.bottom;
    })).toBe(true);
    await flag.click();
    await expect(page.getByTestId("cursor-instance-popover")).toBeVisible();
  });
});
