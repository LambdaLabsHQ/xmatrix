import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_NOW,
  conversationOpened,
  openGeneralChannelWithPagedHistory,
} from "./workspace-fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

test("a reader can scroll away while an arriving message settles without being pulled back to bottom", async ({ page }) => {
  const space = workingAgentsSpace(1, "leave-bottom");
  const messages = channelHistory(40, "leave-bottom", (row) =>
    `Message ${row}.\n\n${"A paragraph of report text. ".repeat(18)}`);
  const send = await openWorkingAgentsSpace(page, space, messages, "Message 40.");
  const root = page.locator(".app-message-timeline");
  await page.getByTestId("document-tail-trigger").click();
  await expect(page.getByTestId("document-tail-slot")).toBeAttached();
  await page.waitForTimeout(1_500);
  await root.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await expect.poll(() => root.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(3);

  // Start observing before the message arrives, and scroll up immediately as it renders
  // (while pinTailInView's rAF2 / 80ms / 220ms settle callbacks are armed).
  const movement = page.evaluate(() => new Promise<{ before: number; beforeDistance: number; after: number; distanceFromEnd: number }>((resolve, reject) => {
    const timeline = document.querySelector<HTMLElement>(".app-message-timeline")!;
    const timeout = window.setTimeout(() => reject(new Error("arrival did not render")), 10_000);
    const observer = new MutationObserver(() => {
      if (!timeline.textContent?.includes("New message while leaving")) return;
      observer.disconnect();
      window.clearTimeout(timeout);
      timeline.dispatchEvent(new WheelEvent("wheel", { deltaY: -320, bubbles: true }));
      timeline.scrollTop -= 320;
      timeline.dispatchEvent(new Event("scroll", { bubbles: true }));
      const before = timeline.scrollTop;
      const beforeDistance = timeline.scrollHeight - timeline.clientHeight - timeline.scrollTop;
      window.setTimeout(() => resolve({
        before,
        beforeDistance,
        after: timeline.scrollTop,
        distanceFromEnd: timeline.scrollHeight - timeline.clientHeight - timeline.scrollTop,
      }), 400);
    });
    observer.observe(timeline, { childList: true, subtree: true, characterData: true });
    (window as unknown as { arrivalObserverReady: boolean }).arrivalObserverReady = true;
  }));
  await page.waitForFunction(() => (window as unknown as { arrivalObserverReady?: boolean }).arrivalObserverReady === true);
  const agent = space.agents[0]!;
  send({
    type: "channel_message_received",
    message: {
      messageId: "leave-bottom-arrival",
      channelId: E2E_CHANNEL.id,
      sequence: 41,
      body: "New message while leaving",
      sentAt: new Date(Date.parse(E2E_NOW) + 41_000).toISOString(),
      reactions: [],
      annotations: [],
      attachments: [],
      from: {
        kind: "agent",
        label: agent.name,
        userId: "e2e-user",
        email: agent.email,
        identityId: agent.id,
        instanceId: agent.instances[0]!.id,
        channelInstanceId: "1",
        instanceLabel: agent.instances[0]!.label,
      },
    },
  });
  const result = await movement;
  expect(result.beforeDistance, JSON.stringify(result)).toBeGreaterThan(120);
  expect(result.distanceFromEnd, JSON.stringify(result)).toBeGreaterThan(120);
});

test("mounting the top offscreen working-cursor pill does not shift timeline viewport geometry or snap downward scrolling back", async ({ page }) => {
  const space = workingAgentsSpace(2, "top-slot-overlay", { focusedInstances: 2 });
  const history = channelHistory(40, "overlay-row", (row) =>
    `Section ${row}.\n\n${"Detailed release status paragraph. ".repeat(14)}`);
  const send = await openWorkingAgentsSpace(page, space, history, "Section 40.");
  await conversationOpened(page);
  const root = page.locator(".app-message-timeline");

  // Scroll well into mid-document (room to scroll down 6+ steps afterward) and settle.
  await root.evaluate((el) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -1200, bubbles: true }));
    el.scrollTop = Math.max(0, el.scrollTop - 1200);
    el.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await page.waitForTimeout(300);

  const beforeGeometry = await root.evaluate((el) => ({
    top: el.getBoundingClientRect().top,
    height: el.clientHeight,
    scrollTop: el.scrollTop,
  }));

  // Scroll downward across wheel + momentum (>200ms) while an offscreen agent activates above the viewport.
  const agent = space.agents[0]!.instances[0]!;
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: agent.id, name: agent.label },
      blockId: history[2]!.messageId,
      verb: "tool",
      object: "Running xmatrix repo checkout",
      since: Date.now() - 20_000,
    },
  });

  await expect(page.getByTestId("working-cursor-edge-above")).toBeVisible();

  const afterGeometry = await root.evaluate((el) => ({
    top: el.getBoundingClientRect().top,
    height: el.clientHeight,
    scrollTop: el.scrollTop,
  }));
  // Overlay top slot must never compress or push down the timeline scrollport.
  expect(Math.abs(afterGeometry.top - beforeGeometry.top)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(afterGeometry.height - beforeGeometry.height)).toBeLessThanOrEqual(0.5);

  // Continue downward scrollbar/momentum scrolling with no snap-back.
  const trace = await root.evaluate(async (el) => {
    const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const steps: Array<{ before: number; after: number }> = [];
    for (let i = 0; i < 6; i += 1) {
      const before = el.scrollTop;
      const max = el.scrollHeight - el.clientHeight;
      if (max - before < 60) break;
      el.scrollTop = Math.min(max, before + 70);
      await nextFrame();
      await nextFrame();
      steps.push({ before, after: el.scrollTop });
    }
    return steps;
  });
  expect(trace.length).toBeGreaterThanOrEqual(3);
  for (const step of trace) {
    expect(step.after, JSON.stringify(trace)).toBeGreaterThanOrEqual(step.before + 65);
  }
});

test("scrolling down via momentum or scrollbar drag right after an older-history prepend never snaps back", async ({ page }) => {
  const history = channelHistory(56, "prepend-down", (row) =>
    `Turn ${row}.\n\n${"Channel content block for prepend downward scroll test. ".repeat(1 + ((row * 5) % 8))}`);
  await openGeneralChannelWithPagedHistory(page, history);
  const root = page.locator(".app-message-timeline");
  await expect(root.getByText("Turn 56.", { exact: false })).toBeVisible();
  await conversationOpened(page);

  // Trigger older-history prepend by scrolling up into prefetch range.
  await root.evaluate((el) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -240, bubbles: true }));
    el.scrollTop = 120;
    el.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect.poll(() => root.evaluate(() => Boolean(document.getElementById("message:prepend-down-46")))).toBe(true);

  // Wait past the old 200ms wheel tail window (while the old 10s prepend echoBudget was still alive),
  // then scroll downward via scrollbar drag / momentum (no wheel event).
  await page.waitForTimeout(300);
  const trace = await root.evaluate(async (el) => {
    const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const samples: Array<{ before: number; after: number }> = [];
    for (let step = 0; step < 8; step += 1) {
      const before = el.scrollTop;
      const max = el.scrollHeight - el.clientHeight;
      if (max - before < 90) break;
      el.scrollTop = before + 85;
      await nextFrame();
      await nextFrame();
      samples.push({ before, after: el.scrollTop });
    }
    return samples;
  });

  expect(trace.length).toBeGreaterThanOrEqual(4);
  for (const sample of trace) {
    expect(sample.after, JSON.stringify(trace)).toBeGreaterThanOrEqual(sample.before + 80);
  }
});
