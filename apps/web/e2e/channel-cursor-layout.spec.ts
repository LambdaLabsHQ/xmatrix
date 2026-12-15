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
      await expect(flag).toContainText("思考中");
      const detail = "正在核对步行路线与开放时间";
      setActivity("tool", detail.repeat(3));
      await expect(flag).toContainText(detail);
      // The label text can update mid-glide. Measure the resting caret so both
      // pointer moves and the press assertion use the same screen position.
      await expect(row.locator("[data-working-cursor-caret]")).toHaveCSS("transform", "none");
      const metrics = await flag.evaluate((el) => {
        const line = el.closest("p")!;
        const mark = line.querySelector(".ProseMirror-yjs-cursor")!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const bounds = el.closest(".app-message-timeline")!.getBoundingClientRect();
        return {
          centerX: box.left + box.width / 2,
          centerY: box.top + box.height / 2,
          rise: (mark.top + mark.bottom - box.top - box.bottom) / 2,
          half: parseFloat(getComputedStyle(line).lineHeight) / 2,
          inside: box.left >= bounds.left && box.right <= bounds.right + 1,
        };
      });
      expect(Math.abs(metrics.rise - metrics.half)).toBeLessThan(1);
      expect(metrics.inside).toBe(true);
      if (width > 600) {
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
        await page.touchscreen.tap(metrics.centerX, metrics.centerY);
      }
      const details = page.getByTestId("cursor-instance-popover");
      await expect(details).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(details).toHaveCount(0);
      setActivity("idle");
      await expect(flag).toHaveCount(0);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect(await capture.evaluate(finish => finish())).toBe(0);
      await capture.dispose();
    });
  });
}
