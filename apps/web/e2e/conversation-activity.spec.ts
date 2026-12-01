import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_USER_SENDER,
  openGeneralChannelWithHistory,
} from "./workspace-fixtures";

/* A conversation keeps talk whole; a runtime's plan is retired, so entries
   of it already stored are left out (docs/design/conversation-activity.md §4). */

test.use(E2E_DESKTOP_CONTEXT);

const at = (minute: number) => new Date(Date.UTC(2026, 6, 1, 18, minute)).toISOString();

const claude = {
  kind: "agent",
  identityId: "agent:claude",
  agentId: "agent:claude",
  agentName: "claude",
  label: "claude:1",
  instanceId: "instance-claude-1",
  userId: "e2e-user",
  email: "",
};
const codex = { ...claude, identityId: "agent:codex", agentId: "agent:codex", agentName: "codex",
  label: "codex:2", instanceId: "instance-codex-2" };
const reviewer = { ...E2E_USER_SENDER, identityId: "user:reviewer", userId: "reviewer", label: "Reviewer" };

let sequence = 0;
function entry(from: object, minute: number, body: string, extra: object = {}) {
  sequence += 1;
  return { messageId: `m-${sequence}`, channelId: "channel-general", sequence, body, sentAt: at(minute),
    from, ...extra };
}
/** An entry of the retired runtime plan, as the Hub stored it. */
function plan(from: object, minute: number, completed: string[], inProgress?: string) {
  return entry(from, minute, completed.map((step) => `✓ ${step}`).join(" · "), {
    metadata: { xmatrixProvenance: "activity", xmatrixActivity: {
      kind: "plan", completed, ...(inProgress ? { inProgress } : {}),
      steps: [...completed.map((text) => ({ text, status: "completed" })),
        ...(inProgress ? [{ text: inProgress, status: "in_progress" }] : [])] } },
  });
}

function history() {
  sequence = 0;
  return [
    entry(reviewer, 0, "Please ship the page Automations, then tell me when it is released."),
    entry(reviewer, 1, "Stack the CLI on top of PR 2."),
    entry(claude, 20, "Progress: running jscpd, knip and tsc."),
    plan(claude, 27, ["jscpd", "knip", "web tsc"], "e2e regression"),
    plan(claude, 28, ["e2e regression 191/191"], "Open PR 2"),
    entry(claude, 29, "The two db cross-space failures fail on main too: a known stale baseline."),
    entry(claude, 29, "↗ Opened pull request LambdaLabsHQ/xmatrix#3043", {
      metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "pull_request",
        repository: "LambdaLabsHQ/xmatrix", number: 3043, url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3043" } },
    }),
    plan(codex, 33, ["merged #3041"]),
    plan(claude, 36, ["CLI"], "Web"),
  ];
}

test("retired plan entries are left out, and talk and pull requests stay whole", async ({ page }) => {
  const messages = history();
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: at(36),
    memberPresence: {
      "agent:claude": { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status: "busy", label: "claude", instances: [{
        id: "instance-claude-1", channelInstanceId: "1", label: "claude:1", connectedAt: at(0),
        lastSeenAt: at(36), status: "busy", intent: "Writing the Web part" }] },
    },
  }, messages);

  const timeline = page.locator(".app-message-timeline");
  await expect(timeline.getByText("The two db cross-space failures fail on main too")).toBeVisible();
  // Every plan entry is left out: no step a runtime once reported reads in the conversation.
  await expect(timeline.getByText("e2e regression 191/191")).toHaveCount(0);
  await expect(timeline.getByText("merged #3041")).toHaveCount(0);
  await expect(timeline.getByText("codex:2")).toHaveCount(0);
  // Its pull request is a slip of its own, like any App's receipt, under its finding.
  const pull = page.locator("[data-pull-requests]");
  await expect(pull).toHaveText(/#3043.*opened by claude:1/u);
  await expect(pull.getByRole("link", { name: "LambdaLabsHQ/xmatrix#3043" }))
    .toHaveAttribute("href", "https://github.com/LambdaLabsHQ/xmatrix/pull/3043");
  // What anyone said stays whole, however soon its sender said more.
  await expect(timeline.getByText("Progress: running jscpd, knip and tsc.")).toBeVisible();

  // A message moments later from the same sender drops the header: the
  // reviewer's second request, claude:1's finding (the plan between is gone),
  // and its pull request after its finding.
  await expect(page.locator('.app-message-row[data-continuation="true"]')).toHaveCount(3);

  // The right-side Agents rail still says what the Instance is on now, as its presence says.
  await expect(page.locator(".app-details")).toContainText("Writing the Web part");

  await page.screenshot({ path: test.info().outputPath("conversation-activity.png"), fullPage: false });
});

async function openWorkFold(page: Page, messages: ReturnType<typeof entry>[]) {
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL, messageCount: messages.length, lastMessageSequence: messages.length, updatedAt: at(1),
  }, messages);
  const fold = page.locator(".app-work-fold");
  await expect(fold).toHaveCount(1);
  return { fold, head: fold.locator(".app-work-fold-head") };
}

test("a finished stretch of work reads apart from the reply above it and opens to its steps", async ({ page }) => {
  sequence = 0;
  const messages = [
    entry(reviewer, 0, "Find the root cause."),
    entry(claude, 1, "Root cause found; no code changed."),
    entry(claude, 1, "Worked for 27s · 2 actions", {
      metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "work", startedAt: at(0),
        endedAt: new Date(Date.parse(at(0)) + 27_000).toISOString(),
        steps: [{ tool: "Bash", detail: "List directory", at: at(0) },
          { tool: "Read", detail: "packages/protocol/src/channel-activity.ts", at: at(0) }] } },
    }),
  ];
  const { fold, head } = await openWorkFold(page, messages);
  await expect(head).toHaveText(/claude:1\s*worked for 27s · 2 actions/u);
  // Not body text: smaller than the reply it follows, on a tinted pill of its own.
  const reply = page.locator(".app-message-timeline").getByText("Root cause found; no code changed.");
  const style = (locator: Locator, key: "fontSize" | "backgroundColor") =>
    locator.evaluate((node, name) => getComputedStyle(node)[name], key);
  expect(Number.parseFloat(await style(fold, "fontSize"))).toBeLessThan(Number.parseFloat(await style(reply, "fontSize")));
  expect(await style(head, "backgroundColor")).not.toBe("rgba(0, 0, 0, 0)");
  await expect(fold.getByText("List directory")).toBeHidden();
  await head.click();
  await expect(fold.locator(".app-work-fold-tool").first()).toHaveText("Bash");
  await expect(fold.getByText("List directory")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("work-fold.png"), fullPage: false });
});

test("a finished stretch of work shows file modification diffs and stats", async ({ page }) => {
  sequence = 0;
  const messages = [
    entry(reviewer, 0, "Update the greeting and add a helper."),
    entry(claude, 1, "Worked for 18s · 3 actions · 2 files", {
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt: at(0),
          endedAt: new Date(Date.parse(at(0)) + 18_000).toISOString(),
          steps: [
            { tool: "Read", detail: "apps/web/src/greeting.ts", at: at(0) },
            {
              tool: "Edit",
              detail: "apps/web/src/greeting.ts",
              diff: " export function greet() {\n-  return \"hi\";\n+  return \"hello\";\n }",
              at: at(0),
            },
            {
              tool: "Write",
              detail: "apps/web/src/helper.ts",
              diff: "+export const ready = true;\n+export const version = 2;",
              at: at(0),
            },
          ],
        },
      },
    }),
    entry(claude, 1, "Updated greeting.ts and added helper.ts."),
  ];
  const { fold, head } = await openWorkFold(page, messages);
  await expect(head).toContainText("worked for 18s · 3 actions · 2 files");
  await expect(head).toContainText("+3");
  await expect(head).toContainText("−1");

  await head.click();
  const diffs = fold.locator("[data-work-step-diff]");
  await expect(diffs).toHaveCount(2);
  await expect(diffs.first().locator(".app-diff-line-removed")).toContainText('return "hi";');
  await expect(diffs.first().locator(".app-diff-line-added")).toContainText('return "hello";');
  await expect(diffs.nth(1).locator(".app-diff-line-added")).toHaveCount(2);

  // Paper style: diff surfaces sit flat on the timeline with no drop shadow, border, or glass caustics.
  const surfaces = fold.locator("[data-work-step-diff-surface]");
  await expect(surfaces).toHaveCount(2);
  const surfaceStyles = await surfaces.evaluateAll((nodes) =>
    nodes.map((node) => {
      const style = getComputedStyle(node);
      const before = getComputedStyle(node, "::before");
      return {
        boxShadow: style.boxShadow,
        borderTopWidth: style.borderTopWidth,
        beforeContent: before.content,
      };
    }),
  );
  for (const surface of surfaceStyles) {
    expect(surface.boxShadow).toBe("none");
    expect(surface.borderTopWidth).toBe("0px");
    expect(surface.beforeContent).toBe("none");
  }
  expect(await fold.locator(".identity-avatar-face").evaluate((node) => getComputedStyle(node).boxShadow)).toBe("none");

  await page.mouse.move(0, 0);
  await page.screenshot({ path: test.info().outputPath("work-fold-diff-desktop.png"), fullPage: false });

  // Verify individual file diff toggles cleanly.
  await diffs.first().locator("summary").click();
  await expect(diffs.first().locator(".app-diff-line-added")).toBeHidden();
  await diffs.first().locator("summary").click();
  await expect(diffs.first().locator(".app-diff-line-added")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath("work-fold-diff-mobile.png"), fullPage: false });
});

/** A channel whose one claude Instance reports `waiting`. */
async function openWaitingChannel(page: Page, waiting: Record<string, unknown>, usage?: Record<string, unknown>) {
  const seen = new Date().toISOString();
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: seen,
    memberPresence: {
      "agent:claude": { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status: "busy", label: "claude", instances: [{
        id: "instance-claude-1", channelInstanceId: "1", label: "claude:1", connectedAt: seen,
        lastSeenAt: seen, status: "busy", runtimeState: { status: "running", waiting },
        ...(usage ? { usage } : {}) }] },
    },
  }, [entry(reviewer, 0, "Merge it once CI is green.")]);
}

/** True when two boxes share more than a hairline of area. */
function boxesOverlap(a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }): boolean {
  return a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1
    && a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
}

function runningLoops(decoration: Locator) {
  return decoration.evaluate(node => node.getAnimations().filter(animation =>
    animation.playState === "running" && animation.effect?.getTiming().iterations === Infinity).length);
}

/** Compare painted phases without coupling the owner to CSS or native clocks. */
async function paintedLoopFrames(decoration: Locator, times: [number, number]): Promise<[Buffer, Buffer]> {
  const loops = await decoration.evaluateHandle(node => node.getAnimations().filter(animation =>
    animation.playState === "running" && animation.effect?.getTiming().iterations === Infinity));
  const frames: Buffer[] = [];
  try {
    expect(await loops.evaluate(animations => animations.length)).toBeGreaterThan(0);
    for (const time of times) {
      await loops.evaluate((animations, time) => {
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = time;
        }
      }, time);
      frames.push(await decoration.screenshot({ animations: "allow" }));
    }
    return [frames[0]!, frames[1]!];
  } finally {
    await loops.evaluate(animations => { for (const animation of animations) animation.play(); });
    await loops.dispose();
  }
}

test("avatar status stays still while live work and rest states change", async ({ page }) => {
  const space = workingAgentsSpace(1, "static-status");
  const agent = space.agents[0]!;
  const messages = channelHistory(1, "static-status", () => "Working now").map(message => ({ ...message,
    from: { kind: "agent", identityId: agent.id, label: agent.name, userId: agent.userId, email: agent.email,
      instanceId: agent.instances[0]!.id, instanceLabel: agent.instances[0]!.label, channelInstanceId: "1" },
  }));
  const send = await openWorkingAgentsSpace(page, space, messages, "Working now");
  const avatar = page.locator(".identity-avatar:has(.identity-avatar-status)").first();
  const dot = avatar.locator(".identity-avatar-status");
  const face = avatar.locator(".identity-avatar-face");
  const still = async () => {
    await expect.poll(() => avatar.evaluate(node =>
      Array.from(node.querySelectorAll(".identity-avatar-face, .identity-avatar-status"))
        .flatMap(element => element.getAnimations())
        .filter(animation => animation.effect?.getTiming().iterations === Infinity).length)).toBe(0);
    await expect(dot).toHaveCSS("opacity", "1");
  };
  const report = (status: string, extra: object = {}) => {
    const instance = { ...agent.instances[0]!, status, ...extra, lastSeenAt: new Date().toISOString() };
    send({ type: "enhanced_presence", agent: { ...agent, status, instances: [instance] } });
    send({ type: "channel_updated", channel: { ...space.channels[0], memberPresence: {
      [agent.id]: { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", label: agent.name, status, instances: [instance] },
    } } });
  };

  await expect(dot).toBeVisible();
  await expect(avatar).toHaveAttribute("aria-label", /busy/);
  await expect(dot).toHaveCSS("background-color", "oklch(0.769 0.188 70.08)");
  await still();
  report("busy", { runtimeState: { status: "running", waiting: { kind: "tool", sinceMillis: Date.now() } } });
  await expect(avatar).toHaveAttribute("aria-label", /waiting on a tool/);
  expect(await dot.evaluate(node => getComputedStyle(node).boxShadow)).not.toBe("none");
  await still();

  report("offline", { rest: "waking" });
  await expect(avatar).toHaveAttribute("data-rest", "waking");
  await expect(face).toHaveCSS("opacity", "0.55");
  expect(await dot.evaluate(node => getComputedStyle(node).boxShadow)).not.toBe("none");
  await expect(face).toHaveClass(/\bgrayscale\b/);
  await still();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await still();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await still();

  report("idle");
  await expect(avatar).toHaveAttribute("aria-label", /idle/);
  await expect(dot).toHaveCSS("background-color", "oklch(0.696 0.17 162.48)");
  await expect(face).toHaveCSS("opacity", "1");
  await expect(face).toHaveCSS("filter", "none");
  await still();
  send({ type: "channel_updated", channel: { ...space.channels[0], memberPresence: {} } });
  send({ type: "agent_lifecycle", channelId: space.channelId(0), agentId: agent.id,
    instanceId: agent.instances[0]!.id, status: "offline", layer: "agent", ts: new Date().toISOString() });
  await expect(avatar).toBeVisible();
  await expect(dot).toHaveCount(0);
});

test("desktop moves waiting plaques and controls into the right-side Agents rail and drops bottom capsules", async ({ page }, testInfo) => {
  await openWaitingChannel(page, {
    kind: "background",
    label: "2 tasks",
    details: ["Subscribe to beta.41 release workflow", "Add the release notes"],
    sinceMillis: Date.now() - 2 * 60_000 - 5_000,
  });

  await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
  const rail = page.locator(".app-details");
  const waiting = rail.locator('[data-waiting="background"]');
  await expect(waiting).toBeVisible();
  await expect(waiting).toContainText("2 tasks");
  await expect(waiting).toContainText("2m");
  await expect(waiting).toContainText("Subscribe to beta.41 release workflow");
  await expect(waiting).toContainText("Add the release notes");

  const toolbar = rail.getByRole("toolbar", { name: "Controls for claude:1" });
  await expect(toolbar.getByRole("button", { name: "Hand off claude:1" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Reborn claude:1" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Stop claude:1" })).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("desktop-rail-waiting-controls.png") });
});

test.describe("narrow viewport work dock", () => {
test.use({ viewport: { width: 1024, height: 900 } });

test("a waiting Instance grows into an island that says what it waits on and for how long", async ({ page }) => {
  await openWaitingChannel(page, { kind: "tool", label: "Wait for CI on PR #3781", details: ["gh pr checks 3781 --watch"],
    sinceMillis: Date.now() - 8 * 60_000 - 5_000 });

  const island = page.locator(".app-agent-work-island");
  await expect(island).toHaveAttribute("data-waiting", "tool");
  await expect(island).toContainText("Waiting");
  await expect(island).toContainText("CI");
  await expect(island).toContainText("8m");
  await expect(island.locator(".app-agent-work-intent")).toHaveAttribute("aria-label", "Waiting: Wait for CI on PR #3781 · 8m");
  // The words say what it waits on, so the face drops its hollow waiting ring.
  await expect(island.locator(".identity-avatar-status")).toBeHidden();
  const ring = island.locator(".app-agent-work-intent-ring");
  await expect(ring).toBeVisible();
  await expect.poll(() => runningLoops(ring)).toBe(1);
  const [earlyRing, laterRing] = await paintedLoopFrames(ring, [0, 400]);
  expect(earlyRing.equals(laterRing)).toBe(false);

  const disc = await island.locator(".app-agent-work-avatar").boundingBox();
  const face = await island.locator(".identity-avatar-face").boundingBox();
  const box = await island.boundingBox();
  if (!disc || !face || !box) throw new Error("work dock not laid out");
  // The capsule grows out of the avatar: same size as the face, no outer ring,
  // and the disc sits at the island's leading end.
  expect(Math.abs(disc.width - face.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(disc.height - face.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.x - disc.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.height - disc.height)).toBeLessThanOrEqual(1);
  // The capsule is the one glass; the disc and face on it drop their own, so
  // nothing stacks into a ring. The words carry the left-to-right sweep.
  const material = await island.evaluate((node) => {
    const own = getComputedStyle(node);
    const disc = getComputedStyle(node.querySelector(".app-agent-work-avatar")!);
    const face = getComputedStyle(node.querySelector(".identity-avatar-face")!);
    return { islandImage: own.backgroundImage, islandBackdrop: own.backdropFilter,
      discBackdrop: disc.backdropFilter, discShadow: disc.boxShadow, faceBackdrop: face.backdropFilter };
  });
  expect(material.islandImage).not.toContain("url(");
  expect(material.islandBackdrop).not.toBe("none");
  expect(material).toMatchObject({ discBackdrop: "none", discShadow: "none", faceBackdrop: "none" });

  const words = island.locator(".app-agent-work-intent-main > .truncate");
  await expect(words).toHaveText("Wait for CI on PR #3781");
  const wordBox = await words.boundingBox();
  let inkPass = 0;
  const inkFrames = async () => {
    const pass = inkPass++;
    const frames: Buffer[] = [];
    for (const time of [550, 1100]) {
      await words.evaluate((node, at) => {
        for (const animation of node.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = at;
        }
      }, time);
      frames.push(await words.screenshot({ animations: "allow", path: test.info().outputPath(`ink-${pass}-${time}.png`) }));
    }
    return frames;
  };
  // The illumination moves over stationary, clipped words. Its CSS/SVG
  // mechanism is deliberately free to change without changing this behavior.
  const [earlyInk, middleInk] = await inkFrames();
  expect(earlyInk.equals(middleInk)).toBe(false);
  expect(await words.boundingBox()).toEqual(wordBox);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => runningLoops(ring)).toBe(0);
  const [steadyInk, laterInk] = await inkFrames();
  expect(steadyInk.equals(laterInk)).toBe(true);
  expect(await words.boundingBox()).toEqual(wordBox);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(() => runningLoops(ring)).toBe(1);

  await page.locator(".app-agent-work-dock").screenshot({ path: test.info().outputPath("waiting-island.png") });
});

test("off-strip work islands rest and resume as scrolling brings them into view", async ({ page }) => {
  const space = workingAgentsSpace(10, "island-scroll", {
    focusedInstances: 10, intent: "Review channel rendering and message performance",
  });
  await openWorkingAgentsSpace(page, space, channelHistory(40, "island-scroll", row => `Work message ${row}`),
    "Work message 40");
  const strip = page.locator(".app-agent-work-scroller");
  const items = strip.locator(":scope > .app-agent-work-item");
  await expect(items).toHaveCount(10);
  const running = (index: number) => items.nth(index).evaluate(node =>
    node.getAnimations({ subtree: true }).filter(animation => animation.playState === "running" &&
      animation.effect?.getTiming().iterations === Infinity).length);
  const ringRunning = (index: number) => runningLoops(items.nth(index).locator(".app-agent-work-intent-ring"));
  const ink = (index: number) => items.nth(index).locator(".app-agent-work-intent-ink");
  const inkClocks = (index: number) => ink(index).evaluate(node => node.getAnimations({ subtree: true }).map(animation => ({
    state: animation.playState, pending: animation.pending,
    currentTime: typeof animation.currentTime === "number" ? animation.currentTime : null,
    startTime: typeof animation.startTime === "number" ? animation.startTime : null,
  })));
  const expectInkClock = async (index: number, state: "running" | "paused") => {
    await expect.poll(() => inkClocks(index)).toEqual([0, 1].map(() => ({
      state, pending: false, currentTime: expect.any(Number),
      startTime: state === "running" ? expect.any(Number) : null,
    })));
    const clocks = await inkClocks(index);
    expect(clocks[0]!.startTime).toBe(clocks[1]!.startTime);
    expect(clocks[0]!.currentTime).toBe(clocks[1]!.currentTime);
    return clocks;
  };
  const expectActiveEnd = async (visible: number, clipped: number) => {
    await expect.poll(() => running(visible)).toBeGreaterThan(0);
    await expect.poll(() => running(clipped)).toBe(0);
    await expect.poll(() => ringRunning(visible)).toBe(1);
    await expect.poll(() => ringRunning(clipped)).toBe(0);
  };
  await expectActiveEnd(0, 9);
  await expectInkClock(0, "running");
  const firstInk = await ink(0).evaluateHandle(node => ({ node, animations: node.getAnimations({ subtree: true }) }));
  const stripBox = await strip.boundingBox();
  const lastBox = await items.last().boundingBox();
  if (!stripBox || !lastBox) throw new Error("work strip is not laid out");
  expect(lastBox.x).toBeGreaterThanOrEqual(stripBox.x + stripBox.width);

  // Reveal half of the last timer. A partially painted decoration runs; an
  // entirely clipped one rests. The strip keeps its overflowing controls.
  await strip.evaluate(node => {
    const ring = node.lastElementChild!.querySelector(".app-agent-work-intent-ring")!.getBoundingClientRect();
    node.scrollLeft += ring.right - node.getBoundingClientRect().left - node.clientWidth - ring.width / 2;
  });
  await expectActiveEnd(9, 0);
  // The previously visible pair keeps one held phase while the strip paints
  // twice. The last island may create its clocks only on this first reveal.
  const heldInk = await expectInkClock(0, "paused");
  await page.evaluate(() => new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }));
  expect(await inkClocks(0)).toEqual(heldInk);
  await expectInkClock(9, "running");
  const partial = await items.last().boundingBox();
  expect(partial!.x).toBeLessThan(stripBox.x + stripBox.width);
  expect(partial!.x + partial!.width).toBeGreaterThan(stripBox.x + stripBox.width);
  await items.last().locator(".app-agent-work-avatar").hover();
  await expect(items.last().locator(".app-agent-work-actions")).toHaveCSS("visibility", "visible");

  await page.mouse.move(0, 0);
  await strip.evaluate(node => { node.scrollLeft = 0; });
  await expectActiveEnd(0, 9);
  const resumedInk = await expectInkClock(0, "running");
  expect(resumedInk[0]!.currentTime!).toBeGreaterThanOrEqual(heldInk[0]!.currentTime!);
  expect(await firstInk.evaluate(({ node, animations }) => {
    const current = node.getAnimations({ subtree: true });
    return node.isConnected && current.length === animations.length && current.every((animation, index) => animation === animations[index]);
  })).toBe(true);
  await firstInk.dispose();
});

test("a usage limit sits on the face, clear of the island's words", async ({ page }) => {
  await openWaitingChannel(page, { kind: "background", label: "1 task", sinceMillis: Date.now() - 5 * 60_000 }, {
    quotaUsages: [{ label: "5h", percent: 100, resetAt: "4102444800" }],
    quotaSource: "provider_api",
  });

  const island = page.locator(".app-agent-work-island");
  const mark = island.locator(".app-agent-work-limit");
  const status = island.locator(".identity-avatar-status");
  const words = island.locator(".app-agent-work-intent");
  await expect(mark).toHaveText("limit");
  // Waiting, the words say so; the face carries no status mark beside the limit.
  await expect(status).toBeHidden();
  const markBox = await mark.boundingBox();
  const wordsBox = await words.boundingBox();
  const faceBox = await island.locator(".identity-avatar-face").boundingBox();
  if (!markBox || !wordsBox || !faceBox) throw new Error("limit marks not laid out");
  expect(boxesOverlap(markBox, wordsBox)).toBe(false);
  // The mark stays on the face. The capsule to the right keeps its words.
  expect(markBox.x).toBeGreaterThanOrEqual(faceBox.x - 4);
  expect(markBox.x + markBox.width).toBeLessThanOrEqual(faceBox.x + faceBox.width + 4);
  await page.locator(".app-agent-work-dock").screenshot({
    path: test.info().outputPath("work-dock-limit-island.png"),
  });
});

test("three limited Instances keep the limit word under the face and the status dot on the corner", async ({ page }) => {
  const seen = new Date().toISOString();
  const usage = {
    quotaUsages: [{ label: "5h", percent: 100, resetAt: "4102444800" }],
    quotaSource: "provider_api",
  };
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: 1,
    lastMessageSequence: 1,
    updatedAt: seen,
    memberPresence: {
      "agent:claude": { registration: { ownerUserId: "owner-1", machineId: "machine-1", harness: "claude" },
        kind: "agent", status: "online", label: "claude", avatarUrl: "/agent-vendors/claude.svg",
        instances: [1, 2, 3].map((number) => ({
          id: `instance-claude-${number}`, channelInstanceId: String(number), label: `claude:${number}`,
          connectedAt: seen, lastSeenAt: seen, status: "idle", usage,
        })),
      },
    },
  }, [entry(reviewer, 0, "Three limited instances.")]);

  const discs = page.locator(".app-agent-work-avatar");
  await expect(discs).toHaveCount(3);
  for (const disc of await discs.all()) {
    const mark = disc.locator(".app-agent-work-limit");
    const dot = disc.locator(".identity-avatar-status");
    await expect(mark).toHaveText("limit");
    const markBox = await mark.boundingBox();
    const dotBox = await dot.boundingBox();
    if (!markBox || !dotBox) throw new Error("limit marks not laid out");
    expect(boxesOverlap(markBox, dotBox)).toBe(false);
    expect(markBox.y).toBeGreaterThanOrEqual(dotBox.y + dotBox.height - 1);
  }
  await page.locator(".app-agent-work-dock").screenshot({
    path: test.info().outputPath("work-dock-limit-discs.png"),
  });
});

test("the island's words and the face each show their own card above the item, in one chrome", async ({ page }) => {
  await openWaitingChannel(page, { kind: "background", label: "2 tasks",
    details: ["Wait for CI on PR #3781", "Run the web e2e suite"], sinceMillis: Date.now() - 3 * 60_000 });

  const item = page.locator(".app-agent-work-item");
  const actions = item.locator(".app-agent-work-actions");
  // The words: what it waits on in particular, and not the Instance's controls.
  await item.locator(".app-agent-work-intent").hover();
  const card = actions.locator('.app-agent-work-action-menu[data-mode="card"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText("2 tasks");
  await expect(card).toContainText("Wait for CI on PR #3781");
  await expect(card).toContainText("Run the web e2e suite");
  await expect(actions.locator('[role="toolbar"]')).toHaveCount(0);
  const cardBox = await card.boundingBox();
  const islandBox = await item.locator(".app-agent-work-island").boundingBox();
  if (!cardBox || !islandBox) throw new Error("card not laid out");
  expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(islandBox.y);
  await page.locator(".app-agent-work-dock").screenshot({ path: test.info().outputPath("waiting-card.png") });

  // The face: the Instance's controls, in the same chrome, also above.
  await item.locator(".app-agent-work-avatar").hover();
  const toolbar = actions.locator('[role="toolbar"]');
  await expect(toolbar).toBeVisible();
  await expect(actions.locator('[data-mode="card"]')).toHaveCount(0);
  const toolbarBox = await toolbar.boundingBox();
  if (!toolbarBox) throw new Error("toolbar not laid out");
  expect(toolbarBox.y + toolbarBox.height).toBeLessThanOrEqual(islandBox.y);
  const chrome = (selector: string) => actions.locator(selector).evaluate((node) => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, radius: style.borderRadius, shadow: style.boxShadow };
  });
  const toolbarChrome = await chrome('[role="toolbar"]');
  await item.locator(".app-agent-work-intent").hover();
  expect(await chrome('[data-mode="card"]')).toEqual(toolbarChrome);
});

});

const github = { kind: "app", identityId: "app:github", label: "GitHub", name: "GitHub", userId: "", email: "" };
const pullUrl = "https://github.com/LambdaLabsHQ/NomadCafe/pull/121";
const pullFact = { repository: "LambdaLabsHQ/NomadCafe", number: 121, url: pullUrl };

function pullRequestLife() {
  sequence = 0;
  const opened = (minute: number, number: number) => entry(claude, minute,
    `↗ Opened pull request LambdaLabsHQ/NomadCafe#${number}`, {
      metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "pull_request",
        repository: "LambdaLabsHQ/NomadCafe", number, url: `https://github.com/LambdaLabsHQ/NomadCafe/pull/${number}` } },
    });
  return [
    entry(reviewer, 10, "Reload automatically when the network comes back."),
    opened(18, 121),
    entry(github, 18, `Following [LambdaLabsHQ/NomadCafe#121](${pullUrl}) in this conversation.`, {
      metadata: { xmatrixProvenance: "activity", xmatrixGitHubPullRequest: { ...pullFact, event: "subscribed",
        title: "Reload when the network returns" } } }),
    entry(github, 19, `CI passed on [LambdaLabsHQ/NomadCafe#121](${pullUrl}) at 3ffa10b.`, {
      metadata: { xmatrixGitHubPullRequest: { ...pullFact, event: "ci_passed", sha: "3ffa10b" } } }),
    entry(github, 20, `yiming reviewed [LambdaLabsHQ/NomadCafe#121](${pullUrl})\n\nCan the retry back off?`, {
      metadata: { xmatrixGitHubPullRequest: { ...pullFact, event: "reviewed", actor: "yiming", verdict: "reviewed",
        words: "Can the retry back off?" } } }),
    entry(github, 23, `CI failed on [LambdaLabsHQ/NomadCafe#121](${pullUrl}) at 9c41d2e: [web](https://github.com/LambdaLabsHQ/NomadCafe/runs/1), ios.`, {
      metadata: { xmatrixGitHubPullRequest: { ...pullFact, event: "ci_failed", sha: "9c41d2e",
        failed: [{ name: "web", url: "https://github.com/LambdaLabsHQ/NomadCafe/runs/1" }, { name: "ios" }], more: 0 } } }),
    opened(24, 122),
    entry(github, 25, `CI passed on [LambdaLabsHQ/NomadCafe#121](${pullUrl}) at 7d02a1c.`, {
      metadata: { xmatrixGitHubPullRequest: { ...pullFact, event: "ci_passed", sha: "7d02a1c" } } }),
    entry(github, 26, `Merged [LambdaLabsHQ/NomadCafe#121](${pullUrl}): Reload on reconnect`, {
      metadata: { xmatrixGitHubPullRequest: { ...pullFact, event: "merged", title: "Reload on reconnect" } } }),
  ];
}

test("GitHub's pull request facts are its messages: one slip per stretch, a review's words whole", async ({ page }) => {
  const messages = pullRequestLife();
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: messages.length,
    lastMessageSequence: messages.length, updatedAt: at(26) }, messages);

  // A stretch of pull request facts is one slip, one entry per pull request; the review ends the first stretch.
  const slips = page.locator("[data-pull-requests]");
  await expect(slips).toHaveCount(2);
  await expect(slips.nth(0).locator("[data-pull-request]")).toHaveCount(1);
  const opened = slips.nth(0).locator("[data-pull-request='#121']");
  // Named from the start by the title read when it was subscribed; the subscription itself is
  // plumbing and says nothing on the line, which reads from opening to what GitHub reported.
  await expect(opened).toHaveText(/#121 Reload when the network returns.*opened by claude:1 · CI passed$/u);
  await expect(opened).not.toContainText("following");
  // A pass is green, the same tick as a connected App; a failure is red.
  await expect(opened.locator("svg[data-ci='passed']")).toHaveCSS("color", /oklch\(0\.696 0\.17 162\.48\)|rgb\(0, 188, 125\)/u);
  await expect(opened.getByRole("link", { name: "LambdaLabsHQ/NomadCafe#121" })).toHaveAttribute("href", pullUrl);
  const later = slips.nth(1).locator("[data-pull-request]");
  await expect(later).toHaveCount(2);
  // Entries stay ordered oldest-to-newest by their latest event: #122 (18:24) sits above #121 (18:26).
  await expect(later.nth(0)).toHaveText(/#122.*opened by claude:1/u);
  // The latest title GitHub said names it; a merge says it is done without "stopped following".
  await expect(later.nth(1)).toHaveText(/#121 Reload on reconnect.*CI failed: web, ios · CI passed · merged$/u);
  // A failure a later pass replaced is history: it reads in the line's ink, not the alarm's red.
  const fixed = later.nth(1).locator("[data-ci='superseded']");
  await expect(fixed).toHaveText("CI failed: web, ios");
  expect(await fixed.evaluate((element) => getComputedStyle(element).color))
    .toBe(await later.nth(1).locator(".app-connector-receipt-detail").evaluate((element) => getComputedStyle(element).color));
  await expect(later.nth(1).getByRole("link", { name: "web" }))
    .toHaveAttribute("href", "https://github.com/LambdaLabsHQ/NomadCafe/runs/1");
  // A person's review is GitHub's message too, its words whole on the same slip.
  const review = page.locator("[data-github-fact='reviewed']");
  await expect(review).toHaveText(/yiming reviewed #121.*Can the retry back off\?/u);
  // These are GitHub's messages: one GitHub header heads the run of them that follows the person's.
  await expect(page.locator(".app-message-timeline").getByText("GitHub", { exact: true })).toHaveCount(1);
  // The same tinted slip as any App's receipt.
  const tint = (slip: Locator) => slip.evaluate((element) =>
    `${getComputedStyle(element).backgroundColor}/${getComputedStyle(element).borderRadius}`);
  expect(await tint(review)).toBe(await tint(slips.nth(0)));
});

test("a followed workflow run's verdict is an entry on GitHub's slip, not a line of talk", async ({ page }) => {
  sequence = 0;
  const runUrl = (id: number) => `https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/${id}`;
  const run = (minute: number, id: number, body: string, metadata?: Record<string, unknown>) =>
    entry(github, minute, body, { messageId: `app:github:run:${id}:channel-general`, ...(metadata ? { metadata } : {}) });
  const messages = [
    entry(reviewer, 10, "Ship it when the train is green."),
    entry(github, 11, `CI passed on [LambdaLabsHQ/NomadCafe#121](${pullUrl}) at 3ffa10b.`, {
      metadata: { xmatrixGitHubPullRequest: { ...pullFact, event: "ci_passed", sha: "3ffa10b" } } }),
    run(12, 41, `Workflow run [Production Release train from 5a840e2bf410162ca7f91cf8a833af805960effe #4111](${runUrl(41)}) in LambdaLabsHQ/NomadCafe passed.`),
    run(13, 42, `Workflow run [Production Release beta.30 hub #1825](${runUrl(42)}) in LambdaLabsHQ/NomadCafe failed.`),
    run(14, 43, `Workflow run [Restore loadCityLabel for single-cafe SSR after #377 (#379) #1544](${runUrl(43)}) in LambdaLabsHQ/NomadCafe was cancelled; [fix(seo): use loadCityMeta after #377 replaced loadCityLabel (#380) #1545](${runUrl(44)}) took its place, and this conversation follows it now.`),
    run(15, 45, `Workflow run [Deploy 5a840e2 #1546](${runUrl(45)}) in LambdaLabsHQ/NomadCafe was cancelled; [Deploy 6507b9f #1547](${runUrl(46)}) took its place and passed.`, {
      xmatrixGitHubWorkflowRun: {
        kind: "replaced_and_completed",
        repository: "LambdaLabsHQ/NomadCafe",
        run: { name: "Deploy 5a840e2bf410162ca7f91cf8a833af805960effe", number: 1546, url: runUrl(45) },
        replacedBy: { name: "Deploy 6507b9f25e46e9571f9d6db6d7c395dc9852aa1c", number: 1547, url: runUrl(46) },
        verdict: "passed",
      },
    }),
    entry(claude, 16, "↗ Opened pull request LambdaLabsHQ/NomadCafe#122", {
      metadata: { xmatrixProvenance: "activity", xmatrixActivity: { kind: "pull_request",
        repository: "LambdaLabsHQ/NomadCafe", number: 122, url: "https://github.com/LambdaLabsHQ/NomadCafe/pull/122" } },
    }),
  ];
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: messages.length,
    lastMessageSequence: messages.length, updatedAt: at(16) }, messages);

  const slips = page.locator("[data-pull-requests]");
  await expect(slips).toHaveCount(1);
  // PR entries and workflow runs stay interleaved in chronological order: #121 (11), 4 runs (12-15), #122 (16).
  const slipEntries = slips.locator(".app-connector-receipt-entry");
  await expect(slipEntries).toHaveCount(6);
  await expect(slipEntries.nth(0)).toHaveAttribute("data-pull-request", "#121");
  await expect(slipEntries.nth(1)).toHaveAttribute("data-workflow-run", "passed");
  await expect(slipEntries.nth(5)).toHaveAttribute("data-pull-request", "#122");
  const entryTimes = await slipEntries.locator("time").evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("datetime") ?? ""));
  expect(entryTimes).toEqual([at(11), at(12), at(13), at(14), at(15), at(16)]);
  const runs = slips.locator("[data-workflow-run]");
  await expect(runs).toHaveCount(4);
  // A commit in a run's name reads by seven characters; the run's number is quiet beside it.
  await expect(runs.nth(0)).toHaveText(/^Production Release train from 5a840e2 #4111/u);
  await expect(runs.nth(0).getByRole("link")).toHaveAttribute("href", runUrl(41));
  await expect(runs.nth(0).locator("svg[data-ci='passed']")).toHaveCount(1);
  await expect(runs.nth(1)).toHaveAttribute("data-workflow-run", "failed");
  await expect(runs.nth(1)).toContainText("failed");
  // A cancelled run handed off to a running replacement stays on the slip and links both runs.
  await expect(runs.nth(2)).toHaveAttribute("data-workflow-run", "cancelled");
  await expect(runs.nth(2)).toContainText("Restore loadCityLabel for single-cafe SSR after #377 (#379) #1544 cancelled");
  await expect(runs.nth(2).locator(".app-connector-receipt-detail"))
    .toHaveText("replaced by fix(seo): use loadCityMeta after #377 replaced loadCityLabel (#380) #1545 · following");
  await expect(runs.nth(2).getByRole("link").nth(0)).toHaveAttribute("href", runUrl(43));
  await expect(runs.nth(2).getByRole("link").nth(1)).toHaveAttribute("href", runUrl(44));
  // When the replacement already finished, its verdict heads the entry and notes the cancelled run beneath.
  await expect(runs.nth(3)).toHaveAttribute("data-workflow-run", "passed");
  await expect(runs.nth(3).locator("svg[data-ci='passed']")).toHaveCount(1);
  await expect(runs.nth(3).locator(".app-connector-receipt-head")).toContainText("Deploy 6507b9f #1547");
  await expect(runs.nth(3).locator(".app-connector-receipt-detail")).toHaveText("replaced Deploy 5a840e2 #1546 · cancelled");
  await expect(runs.nth(3).getByRole("link").nth(0)).toHaveAttribute("href", runUrl(46));
  await expect(runs.nth(3).getByRole("link").nth(1)).toHaveAttribute("href", runUrl(45));
  await expect(page.locator(".app-message-timeline").getByText(/^Workflow run /u)).toHaveCount(0);
});

test("an in-progress persisted work activity survives reload as a live pill with steps and file diffs", async ({ page }) => {
  sequence = 0;
  const startedAt = new Date(Date.now() - 8_000).toISOString();
  const step1At = new Date(Date.now() - 6_000).toISOString();
  const step2At = new Date(Date.now() - 2_000).toISOString();
  const messages = [
    entry(reviewer, 0, "Persist the live work steps and file edits."),
    entry(claude, 1, "Worked for 8s · 2 actions · 1 file", {
      messageId: "work-persisted-1",
      metadata: {
        xmatrixProvenance: "activity",
        xmatrixActivity: {
          kind: "work",
          startedAt,
          endedAt: step2At,
          inProgress: true,
          steps: [
            { tool: "Read", detail: "apps/web/src/components/dashboard/live-work-mark.tsx", at: step1At },
            { tool: "Edit", detail: "apps/web/src/components/dashboard/live-work-mark.tsx", diff: "-const old = 1;\n+const next = 2;", at: step2At },
          ],
        },
      },
    }),
  ];

  // Instance is still busy when the page loads (simulating a mid-turn browser refresh).
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: step2At,
    memberPresence: {
      "agent:claude": {
        registration: FIXTURE_AGENT_REGISTRATION,
        kind: "agent",
        status: "busy",
        label: "claude",
        instances: [{
          id: "instance-claude-1",
          channelInstanceId: "1",
          label: "claude:1",
          connectedAt: startedAt,
          lastSeenAt: step2At,
          status: "busy",
        }],
      },
    },
  }, messages);

  const livePill = page.locator(".app-work-fold[data-work-steps='2']");
  await expect(livePill).toBeVisible();
  await expect(livePill).toContainText("claude:1");
  await expect(livePill).toContainText("2 actions");
  await expect(livePill).toContainText("Edit");
  await expect(livePill).toContainText("+1");
  await expect(livePill).toContainText("−1");

  // Expanding the live pill reveals both persisted steps and the file diff without waiting for any WS frame.
  await livePill.locator("button[data-action='steps']").click();
  await expect(livePill).toContainText("Read");
  await expect(livePill).toContainText("+const next = 2;");
});
