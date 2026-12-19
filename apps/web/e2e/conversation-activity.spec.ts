import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { channelHistory, openWorkingAgentsSpace, workingAgentsSpace } from "./working-agents-fixtures";
import {
  E2E_CHANNEL,
  E2E_DESKTOP_CONTEXT,
  E2E_USER_SENDER,
  openChannelDetails,
  openGeneralChannelWithHistory,
  routeHumanSocket,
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

  // The on-demand Agents drawer still says what the Instance is on now, as its presence says.
  const details = await openChannelDetails(page);
  await expect(details).toContainText("Writing the Web part");

  await page.screenshot({ path: test.info().outputPath("conversation-activity.png"), fullPage: false });
});

async function openProofTermPanel(page: Page, messages: ReturnType<typeof entry>[]) {
  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL, messageCount: messages.length, lastMessageSequence: messages.length, updatedAt: at(1),
  }, messages);
  // In 5.0 finished work attaches as a causal Proof Term on its host block rather than a standalone row.
  await expect(page.locator(".app-work-fold")).toHaveCount(0);
  const trigger = page.getByTestId("block-proof-term-trigger");
  await expect(trigger).toHaveCount(1);
  return { trigger, panel: page.getByTestId("block-proof-term-panel") };
}

test("a finished stretch of work attaches as a proof term on its reply and opens to its steps", async ({ page }) => {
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
  const { trigger, panel } = await openProofTermPanel(page, messages);
  await expect(panel).toHaveCount(0);
  await expect(page.getByText("List directory")).toBeHidden();
  const reply = page.locator(".app-message-timeline").getByText("Root cause found; no code changed.");
  await reply.hover();
  await trigger.click();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/claude:1\s*27s · 2 actions/u);
  // Not body text: smaller than the reply it accompanies, rendered as quiet borderless marginalia.
  const style = (locator: Locator, key: "fontSize" | "backgroundColor") =>
    locator.evaluate((node, name) => getComputedStyle(node)[name], key);
  expect(Number.parseFloat(await style(panel, "fontSize"))).toBeLessThan(Number.parseFloat(await style(reply, "fontSize")));
  expect(await style(panel, "backgroundColor")).toBe("rgba(0, 0, 0, 0)");
  await expect(panel.locator(".app-work-fold-tool").first()).toHaveText("Bash");
  await expect(panel.getByText("List directory")).toBeVisible();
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
  const { trigger, panel } = await openProofTermPanel(page, messages);
  await page.locator(".app-message-timeline").getByText("Updated greeting.ts and added helper.ts.").hover();
  await trigger.click();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("18s · 3 actions");
  await expect(panel).toContainText("+3");
  await expect(panel).toContainText("−1");

  const diffs = panel.locator("[data-work-step-diff]");
  await expect(diffs).toHaveCount(2);
  await expect(diffs.first().locator(".app-diff-line-removed")).toContainText('return "hi";');
  await expect(diffs.first().locator(".app-diff-line-added")).toContainText('return "hello";');
  await expect(diffs.nth(1).locator(".app-diff-line-added")).toHaveCount(2);

  // Paper style: diff surfaces sit flat on the timeline with no drop shadow, border, or glass caustics.
  const surfaces = panel.locator("[data-work-step-diff-surface]");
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
  await expect(panel.locator(".identity-avatar, .identity-avatar-face")).toHaveCount(0);
  const alignedLeft = await page.evaluate(() => {
    const work = document.querySelector('[data-testid="block-proof-term-panel"]');
    const prose = document.querySelector(".app-message-row .rich-message");
    if (!work || !prose) return null;
    return Math.abs(work.getBoundingClientRect().left - prose.getBoundingClientRect().left);
  });
  expect(alignedLeft).not.toBeNull();
  expect(alignedLeft!).toBeLessThanOrEqual(1);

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

test("avatar status stays still while live work and rest states change", async ({ page }) => {
  const space = workingAgentsSpace(1, "static-status");
  const agent = space.agents[0]!;
  const messages = channelHistory(1, "static-status", () => "Working now").map(message => ({ ...message,
    from: { kind: "agent", identityId: agent.id, label: agent.name, userId: agent.userId, email: agent.email,
      instanceId: agent.instances[0]!.id, instanceLabel: agent.instances[0]!.label, channelInstanceId: "1" },
  }));
  const send = await openWorkingAgentsSpace(page, space, messages, "Working now");
  const avatar = page.locator(".app-details [data-rail-agent] .identity-avatar").first();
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
  await expect(face).toHaveCSS("box-shadow", "none");
  await expect(face).toHaveCSS("backdrop-filter", "none");
  await expect(avatar).toHaveAttribute("aria-label", /busy/);
  await expect(dot).toHaveCSS("background-color", "oklch(0.769 0.188 70.08)");
  await still();
  report("busy", { runtimeState: { status: "running", waiting: { kind: "tool", sinceMillis: Date.now() } } });
  await expect(avatar).toHaveAttribute("aria-label", /waiting on a tool/);
  expect(await dot.evaluate(node => getComputedStyle(node).boxShadow)).not.toBe("none");
  await still();

  report("offline", { rest: "sleeping" });
  await expect(avatar).toHaveAttribute("data-rest", "sleeping");
  await expect(face).toHaveCSS("opacity", "0.55");
  await expect(face).toHaveClass(/\bgrayscale\b/);

  report("offline", { rest: "waking" });
  await expect(avatar).toHaveAttribute("data-rest", "waking");
  await expect(avatar).toHaveAttribute("aria-label", /starting/);
  await expect(face).toHaveCSS("opacity", "1");
  await expect(face).toHaveCSS("filter", "none");
  expect(await dot.evaluate(node => getComputedStyle(node).boxShadow)).not.toBe("none");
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
  await expect(page.locator(".app-details [data-rail-agent]")).toHaveCount(0);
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
  const rail = await openChannelDetails(page);
  const agentRow = rail.locator('[data-rail-agent="instance-claude-1"]');
  await expect(agentRow).toBeVisible();
  const compactBox = await agentRow.boundingBox();
  expect(compactBox?.height ?? 999).toBeLessThanOrEqual(56);
  await expect(agentRow).toContainText("2 tasks");
  await expect(agentRow).toContainText("2m");

  await agentRow.locator('[data-rail-agent-details-trigger="instance-claude-1"]').click();
  const popover = rail.locator('[data-rail-agent-popover="instance-claude-1"]');
  const waiting = popover.locator('[data-waiting="background"]');
  await expect(waiting).toBeVisible();
  await expect(waiting).toContainText("2 tasks");
  await expect(waiting).toContainText("2m");
  await expect(waiting).toContainText("Subscribe to beta.41 release workflow");
  await expect(waiting).toContainText("Add the release notes");

  const toolbar = popover.getByRole("toolbar", { name: "Controls for claude:1" });
  await expect(toolbar.getByRole("button", { name: "Hand off claude:1" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Reborn claude:1" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Stop claude:1" })).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("desktop-rail-waiting-controls.png") });
});

test.describe("narrow viewport agents drawer", () => {
  test.use({ viewport: { width: 1024, height: 900 } });

  test("narrow desktop drops bottom capsules and auto-hides the docked rail with no header drawer button, while mobile More surfaces attention and opens waiting & limit plaques", async ({ page }, testInfo) => {
    await openWaitingChannel(page, {
      kind: "tool",
      label: "Wait for CI on PR #3781",
      details: ["gh pr checks 3781 --watch"],
      sinceMillis: Date.now() - 8 * 60_000 - 5_000,
    }, {
      quotaUsages: [{ label: "5h", percent: 100, resetAt: "4102444800" }],
      quotaSource: "provider_api",
    });

    await expect(page.locator(".app-agent-work-item")).toHaveCount(0);
    await expect(page.locator(".app-agent-work-island")).toHaveCount(0);
    await expect(page.locator(".app-channel-bottom-dock")).toHaveCount(0);
    // The shell can reserve the wide rail before matchMedia resolves. At
    // 1024px only its empty, hidden placeholder may remain in the DOM.
    await expect(page.locator(".app-details")).toBeHidden();
    await expect(page.locator('.app-details:not([data-testid="desktop-details-rail-placeholder"][aria-hidden="true"]:empty)')).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Channel details" })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    const moreTrigger = page.locator("button.app-mobile-channel-more-button");
    await expect(moreTrigger).toBeVisible();
    await expect(moreTrigger).toHaveAttribute("data-agent-attention", "1");
    await moreTrigger.click();

    const drawer = page.locator(".app-details");
    await drawer.locator('[data-rail-agent-details-trigger]').first().click();
    const popover = drawer.locator('[data-rail-agent-popover]').first();
    const waiting = popover.locator('[data-waiting="tool"]');
    await expect(waiting).toBeVisible();
    await expect(waiting).toHaveAttribute("aria-label", /^waiting: Wait for CI on PR #3781 · 8m$/i);
    await expect(waiting).toContainText("Wait for CI on PR #3781");
    await expect(waiting).toContainText("gh pr checks 3781 --watch");
    await expect(popover.locator('[title*="Usage limit reached"]').first()).toBeVisible();

    const toolbar = popover.getByRole("toolbar", { name: "Controls for claude:1" });
    await expect(toolbar.getByRole("button", { name: "Hand off claude:1" })).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "Reborn claude:1" })).toBeVisible();
    await expect(toolbar.getByRole("button", { name: "Stop claude:1" })).toBeVisible();

    await page.screenshot({ path: testInfo.outputPath("narrow-drawer-waiting-limit.png") });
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

test("GitHub's pull request facts fold across stretches by PR number while single-event slips and reviews stay whole", async ({ page }) => {
  const messages = pullRequestLife();
  await openGeneralChannelWithHistory(page, { ...E2E_CHANNEL, messageCount: messages.length,
    lastMessageSequence: messages.length, updatedAt: at(26) }, messages);

  // #121 spans two stretches around yiming's review, so all 6 of its lifecycle events collapse into one current-status PR row.
  const foldedPr = page.getByTestId("pr-lifecycle-fold");
  await expect(foldedPr).toHaveCount(1);
  await expect(foldedPr).toHaveAttribute("data-pr-status", "merged");
  await expect(foldedPr).toContainText("#121");
  await expect(foldedPr).toContainText("Reload on reconnect");
  await expect(foldedPr).toContainText("已合并");
  await expect(foldedPr).toContainText("6 条事件");
  await expect(foldedPr.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", pullUrl);

  // Expanding the PR fold reveals every historical event (opening, CI fail/pass, merge).
  await foldedPr.getByTestId("pr-lifecycle-fold-toggle").click();
  await expect(foldedPr.getByTestId("pr-lifecycle-fold-events").locator("li")).toHaveCount(6);
  await foldedPr.getByTestId("pr-lifecycle-fold-toggle").click();

  // #122 only has one event, so it remains as its own native pull request slip.
  const slips = page.locator("[data-pull-requests]");
  await expect(slips).toHaveCount(1);
  await expect(slips.nth(0).locator("[data-pull-request]")).toHaveCount(1);
  await expect(slips.nth(0).locator("[data-pull-request='#122']")).toHaveText(/#122.*opened by claude:1/u);

  // A person's review is GitHub's message too, its words whole and never folded away.
  const review = page.locator("[data-github-fact='reviewed']");
  await expect(review).toHaveText(/yiming reviewed #121.*Can the retry back off\?/u);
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
  // Folding collapses the earlier prefix at the top and keeps the newest 2 (bottommost) entries visible.
  const collapsedGroup = slips.getByTestId("pr-slip-collapsed-group");
  await expect(collapsedGroup).toHaveCount(1);
  await expect(collapsedGroup).toHaveAttribute("data-collapsed-count", "4");
  const slipEntries = slips.locator(".app-connector-receipt-entry");
  await expect(slipEntries).toHaveCount(6);
  await expect(slipEntries.nth(0)).toBeHidden();
  await expect(slipEntries.nth(3)).toBeHidden();
  await expect(slipEntries.nth(4)).toBeVisible();
  await expect(slipEntries.nth(5)).toBeVisible();
  await expect(slipEntries.nth(4)).toContainText("Deploy 6507b9f #1547");
  await expect(slipEntries.nth(5)).toHaveAttribute("data-pull-request", "#122");
  // Expanding the top summary reveals the earlier 4 entries above the newest 2 in strict chronological order.
  await collapsedGroup.locator("summary").click();
  await expect(slipEntries.nth(0)).toBeVisible();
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

  // GitHub PR and workflow slips share the tinted connector receipt card layout:
  // a padded slip container, a 15px icon inline beside the subject, and 22px-indented detail rows.
  const slipLayout = await slips.first().evaluate((slip) => {
    const style = getComputedStyle(slip);
    const head = slip.querySelector<HTMLElement>(".app-connector-receipt-head");
    const icon = head?.querySelector<SVGElement>("svg");
    const subject = head?.querySelector<HTMLElement>(".app-connector-receipt-subject");
    const detail = slip.querySelector<HTMLElement>(".app-connector-receipt-detail");
    const iconRect = icon?.getBoundingClientRect();
    const subjectRect = subject?.getBoundingClientRect();
    return {
      display: style.display,
      flexDirection: style.flexDirection,
      borderRadius: style.borderRadius,
      paddingLeft: style.paddingLeft,
      backgroundColor: style.backgroundColor,
      headDisplay: head ? getComputedStyle(head).display : null,
      iconWidth: iconRect?.width ?? 0,
      iconHeight: iconRect?.height ?? 0,
      iconRight: iconRect?.right ?? 0,
      iconTop: iconRect?.top ?? 0,
      subjectLeft: subjectRect?.left ?? 0,
      subjectTop: subjectRect?.top ?? 0,
      detailPaddingLeft: detail ? getComputedStyle(detail).paddingLeft : null,
    };
  });
  expect(slipLayout.display).toBe("flex");
  expect(slipLayout.flexDirection).toBe("column");
  expect(slipLayout.borderRadius).toBe("10px");
  expect(slipLayout.paddingLeft).toBe("14px");
  expect(slipLayout.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(slipLayout.headDisplay).toBe("flex");
  expect(slipLayout.iconWidth).toBe(15);
  expect(slipLayout.iconHeight).toBe(15);
  expect(slipLayout.subjectLeft).toBeGreaterThan(slipLayout.iconRight);
  expect(Math.abs(slipLayout.iconTop - slipLayout.subjectTop)).toBeLessThan(8);
  expect(slipLayout.detailPaddingLeft).toBe("22px");
});

test("GitHub slip folding keeps the newest bottom entries visible and collapses earlier items above them", async ({ page }) => {
  sequence = 0;
  const repo = "LambdaLabsHQ/xmatrix";
  const prUrlFor = (num: number) => `https://github.com/${repo}/pull/${num}`;
  const runUrlFor = (id: number) => `https://github.com/${repo}/actions/runs/${id}`;
  const messages = [
    entry(reviewer, 10, "Ship the fix and monitor beta."),
    entry(github, 11, `Merged ${repo}#2869`, {
      metadata: {
        xmatrixGitHubPullRequest: {
          repository: repo, number: 2869, url: prUrlFor(2869), event: "status",
          state: "merged", title: "fix(web): earlier merged PR", actor: "Danielmelody",
        },
      },
    }),
    entry(github, 12, `Merged ${repo}#2870`, {
      metadata: {
        xmatrixGitHubPullRequest: {
          repository: repo, number: 2870, url: prUrlFor(2870), event: "status",
          state: "merged", title: "fix(protocol,hub,web): preserve pending empty paragraphs", actor: "Danielmelody",
        },
      },
    }),
    entry(github, 13, "Commit 9178082 failed", {
      messageId: "app:github:commit:lambdalabshq/xmatrix@9178082:channel-general",
      metadata: {
        xmatrixGitHubWorkflowRun: {
          kind: "group",
          repository: repo,
          commitSha: "9178082",
          state: "failed",
          runs: [
            { runId: 801, name: "Deploy Server Beta hub,web at 9178082", number: 8, url: runUrlFor(801), status: "failed" },
            { runId: 802, name: "Deploy Server Beta hub,web at 9178082", number: 9, url: runUrlFor(802), status: "passed" },
          ],
        },
      },
    }),
    entry(github, 14, "Commit 6671412 passed", {
      messageId: "app:github:commit:lambdalabshq/xmatrix@6671412:channel-general",
      metadata: {
        xmatrixGitHubWorkflowRun: {
          kind: "group",
          repository: repo,
          commitSha: "6671412",
          state: "passed",
          runs: [
            { runId: 803, name: "Production Release train from 6671412", number: 5370, url: runUrlFor(803), status: "passed" },
          ],
        },
      },
    }),
  ];

  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: at(14),
  }, messages);

  const slip = page.locator("[data-pull-requests]").first();
  const collapsedGroup = slip.getByTestId("pr-slip-collapsed-group");
  await expect(collapsedGroup).toHaveAttribute("data-collapsed-count", "2");
  await expect(collapsedGroup.locator("summary")).toContainText("较早 2 个已合并 PR（#2869, #2870）");

  const entries = slip.locator(".app-connector-receipt-entry");
  await expect(entries).toHaveCount(4);
  // Earlier 2 merged PRs stay folded inside the top disclosure; newest 2 (bottommost) entries stay visible below.
  await expect(entries.nth(0)).toBeHidden();
  await expect(entries.nth(1)).toBeHidden();
  await expect(entries.nth(2)).toBeVisible();
  await expect(entries.nth(3)).toBeVisible();
  await expect(entries.nth(2)).toContainText("9178082");
  await expect(entries.nth(3)).toContainText("6671412");

  // Collapsed summary sits visually ABOVE the newest visible entries, and 6671412 sits below 9178082.
  const positions = await Promise.all([
    collapsedGroup.locator("summary").boundingBox(),
    entries.nth(2).boundingBox(),
    entries.nth(3).boundingBox(),
  ]);
  expect(positions[0]!.y).toBeLessThan(positions[1]!.y);
  expect(positions[1]!.y).toBeLessThan(positions[2]!.y);

  // Expanding reveals the earlier entries above the newest entries in chronological order.
  await collapsedGroup.locator("summary").click();
  await expect(entries.nth(0)).toBeVisible();
  await expect(entries.nth(1)).toBeVisible();
  const times = await entries.locator("time").evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("datetime") ?? ""));
  expect(times).toEqual([at(11), at(12), at(13), at(14)]);
});

async function expectRunningCommitWorkflow(
  page: Page,
  commitSha: string,
  expectedRunRows: number,
  expectedRunTitle: string,
) {
  const run = page.locator("[data-workflow-run='running']");
  await expect(run).toHaveCount(1);
  await expect(run).toContainText(`Commit ${commitSha}`);
  await expect(run).toContainText("运行中");
  await expect(run.locator("svg[data-ci='running']")).toHaveCount(1);
  await expect(run.locator(".app-ci-spinner")).toHaveCount(2);
  await expect(run.locator(".app-connector-receipt-detail")).toContainText(expectedRunTitle);
  await expect(run.locator(".app-connector-receipt-detail .app-ci-spinner")).toHaveCount(1);
  await expect(run.locator(".app-connector-receipt-detail [data-workflow-elapsed]")).toHaveCount(1);
  await expect(run.locator(".app-connector-receipt-detail [data-workflow-elapsed]")).toContainText(/运行中 · (?:\d+s|\d+m(?: \d+s)?|\d+h(?: \d+m)?)/u);

  // Workflow run rows stay single-line aligned (run number and status never wrap below a long workflow title).
  const singleLineRows = await run.locator(".app-connector-receipt-detail > div").evaluateAll((rows) =>
    rows.map((row) => row.getBoundingClientRect().height));
  expect(singleLineRows.length).toBe(expectedRunRows);
  for (const height of singleLineRows) {
    expect(height).toBeLessThan(30);
  }
  return run;
}

test("a running commit workflow spins its GitHub slip mark like GitHub's pending check", async ({ page }) => {
  sequence = 0;
  const repo = "LambdaLabsHQ/xmatrix";
  const runUrlFor = (id: number) => `https://github.com/${repo}/actions/runs/${id}`;
  const messages = [
    entry(reviewer, 10, "Watch the release train."),
    entry(github, 11, "Commit f497a8d running", {
      messageId: "app:github:commit:lambdalabshq/xmatrix@f497a8d:channel-general",
      metadata: {
        xmatrixGitHubWorkflowRun: {
          kind: "group",
          repository: repo,
          commitSha: "f497a8d",
          state: "running",
          runs: [
            {
              runId: 901,
              name: "Production Release Intent beta hub,web at f497a8d",
              number: 2669,
              url: runUrlFor(901),
              status: "passed",
            },
            {
              runId: 902,
              name: "Production Release train from f497a8d",
              number: 5495,
              url: runUrlFor(902),
              status: "running",
            },
          ],
        },
      },
    }),
  ];

  await openGeneralChannelWithHistory(page, {
    ...E2E_CHANNEL,
    messageCount: messages.length,
    lastMessageSequence: messages.length,
    updatedAt: at(11),
  }, messages);

  await expectRunningCommitWorkflow(page, "f497a8d", 2, "Production Release train from f497a8d");
});

test("running commit workflow row and attached live status cursor keep crisp alignment and full agent label", async ({ page }) => {
  sequence = 0;
  const repo = "LambdaLabsHQ/nomadcafe";
  const prUrl = (n: number) => `https://github.com/${repo}/pull/${n}`;
  const runUrl = (id: number) => `https://github.com/${repo}/actions/runs/${id}`;
  const space = workingAgentsSpace(1, "run-ui", { focusedInstances: 1 });
  const baseAgent = space.agents[0]!;
  const baseInst = baseAgent.instances[0]!;
  const agInst = {
    ...baseInst,
    id: "instance-antigravity-1",
    label: "antigravity:1",
    channelInstanceId: "1",
    model: "gemini-3-pro",
    hostname: "devbox-1",
  };
  const baseChannel = space.channels[0]!;
  const basePresence = (baseChannel.memberPresence as Record<string, Record<string, unknown>>)[baseAgent.id]!;
  const customSpace = {
    ...space,
    agents: [{ ...baseAgent, name: "antigravity", type: "antigravity", instances: [agInst] }],
    channels: [
      {
        ...baseChannel,
        memberPresence: {
          [baseAgent.id]: {
            ...basePresence,
            registration: { ...FIXTURE_AGENT_REGISTRATION, harness: "antigravity" },
            label: "antigravity",
            instances: [agInst],
          },
        },
      },
      ...space.channels.slice(1),
    ],
  };

  const messages = [
    entry(reviewer, 10, "除了 1024 的硬上限本身不合理外，section 编辑路径可能还有个额外 bug，我已经把两件事记在同一个工单里方便一起推进。"),
    entry(github, 11, "PR #527 merged", {
      messageId: "app:github:pr:lambdalabshq/nomadcafe#527:channel-general",
      metadata: {
        xmatrixGitHubPullRequest: {
          event: "status",
          repository: repo,
          number: 527,
          url: prUrl(527),
          title: "fix(photos): preserve pending upload preview",
          state: "merged",
          actor: "Danielmelody",
          latestCi: { sha: "89fe06b1234", state: "passed" },
        },
      },
    }),
    entry(github, 12, "Commit 89fe06b passed", {
      messageId: "app:github:commit:lambdalabshq/nomadcafe@89fe06b:channel-general",
      metadata: {
        xmatrixGitHubWorkflowRun: {
          kind: "group",
          repository: repo,
          commitSha: "89fe06b",
          state: "passed",
          runs: [{ runId: 1840, name: "CI & Deploy", number: 1840, url: runUrl(1840), status: "passed" }],
        },
      },
    }),
    entry(github, 13, "PR #528 merged", {
      messageId: "app:github:pr:lambdalabshq/nomadcafe#528:channel-general",
      metadata: {
        xmatrixGitHubPullRequest: {
          event: "status",
          repository: repo,
          number: 528,
          url: prUrl(528),
          title: "chore(photos): log moderation retries",
          state: "merged",
          actor: "Danielmelody",
          latestCi: { sha: "12ab34c9999", state: "passed" },
        },
      },
    }),
    entry(github, 14, "PR #529 merged", {
      messageId: "app:github:pr:lambdalabshq/nomadcafe#529:channel-general",
      metadata: {
        xmatrixGitHubPullRequest: {
          event: "status",
          repository: repo,
          number: 529,
          url: prUrl(529),
          title: "feat(photos): auto-queue unreviewed pending photos for AI moderation",
          state: "merged",
          actor: "Danielmelody",
          latestCi: { sha: "cf44f681234", state: "passed" },
        },
      },
    }),
    entry(github, 15, "Commit 0bce9ea running", {
      messageId: "app:github:commit:lambdalabshq/nomadcafe@0bce9ea:channel-general",
      metadata: {
        xmatrixGitHubWorkflowRun: {
          kind: "group",
          repository: repo,
          commitSha: "0bce9ea",
          state: "running",
          runs: [
            {
              runId: 1846,
              name: "feat(photos): auto-queue unreviewed pending photos for AI moderation",
              number: 1846,
              url: runUrl(1846),
              status: "running",
            },
          ],
        },
      },
    }),
  ];

  const send = await openWorkingAgentsSpace(page, customSpace, messages, "Commit 0bce9ea");
  send({
    type: "working_presence",
    channelId: E2E_CHANNEL.id,
    record: {
      actor: { kind: "agent", id: agInst.id, name: agInst.label },
      blockId: "app:github:commit:lambdalabshq/nomadcafe@0bce9ea:channel-general",
      verb: "tool",
      since: Date.now() - 14_000,
    },
  });
  send({
    type: "instance_live",
    instanceId: agInst.id,
    channelId: E2E_CHANNEL.id,
    seq: 1,
    segmentId: "seg-running-ui",
    state: "tool",
    toolName: "status",
    toolDetail: "Waiting for master CI + beta deploy",
    anchorMessageId: "app:github:commit:lambdalabshq/nomadcafe@0bce9ea:channel-general",
  });

  await expectRunningCommitWorkflow(
    page,
    "0bce9ea",
    1,
    "feat(photos): auto-queue unreviewed pending photos for AI moderation",
  );

  // Attached live cursor keeps the full agent label (never crushed to `anti...`) and strips raw `status · ` prefix.
  const flag = page.locator('[data-working-cursor-flag="true"]').first();
  await expect(flag).toBeVisible();
  await expect(flag).toContainText("antigravity:1");
  await expect(flag).toContainText("Waiting for master CI + beta deploy");
  await expect(flag).not.toContainText("status ·");
  const labelTruncated = await flag.getByText("antigravity:1", { exact: true }).evaluate(
    (el) => el.scrollWidth > el.clientWidth + 1,
  );
  expect(labelTruncated).toBe(false);

  if (process.env.RUNNING_UI_AUDIT_DIR) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    const slip = page.locator(".app-connector-receipt").first();
    const box = await slip.boundingBox();
    const flagBox = await flag.boundingBox();
    if (box && flagBox) {
      await page.screenshot({
        path: `${process.env.RUNNING_UI_AUDIT_DIR}/running-ui-desktop-1440.png`,
        clip: {
          x: Math.max(0, box.x - 24),
          y: Math.max(0, box.y - 24),
          width: Math.min(1440 - Math.max(0, box.x - 24), Math.max(box.width, flagBox.width) + 64),
          height: Math.max(box.y + box.height, flagBox.y + flagBox.height) - Math.max(0, box.y - 24) + 28,
        },
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileSlip = page.locator(".app-connector-receipt").first();
    const mobileBox = await mobileSlip.boundingBox();
    const mobileFlagBox = await flag.boundingBox();
    if (mobileBox && mobileFlagBox) {
      await page.screenshot({
        path: `${process.env.RUNNING_UI_AUDIT_DIR}/running-ui-mobile-390.png`,
        clip: {
          x: 0,
          y: Math.max(0, mobileBox.y - 20),
          width: 390,
          height: Math.min(844 - Math.max(0, mobileBox.y - 20), Math.max(mobileBox.y + mobileBox.height, mobileFlagBox.y + mobileFlagBox.height) - Math.max(0, mobileBox.y - 20) + 28),
        },
      });
    }
  }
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

  // Instance is still busy when the page loads (simulating a mid-turn browser refresh),
  // and Hub pushes its authoritative reconnect working_presence snapshot upon focus.
  await routeHumanSocket(page, (frame, reply) => {
    if (frame.type === "ping") reply({ type: "pong", requestId: frame.requestId });
    if (frame.type === "user_focus_channel" && frame.channelId === E2E_CHANNEL.id) {
      reply({
        type: "working_presence",
        channelId: E2E_CHANNEL.id,
        record: {
          actor: { kind: "agent", id: "instance-claude-1", name: "claude:1" },
          blockId: "work-persisted-1",
          verb: "tool",
          since: Date.parse(startedAt),
        },
      });
    }
  });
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

  // Persisted in-progress work renders inside the Agent's pure solid-color cursor (zero LiveWorkFold),
  // and clicking the cursor reveals persisted steps, diff stats, and file diffs without waiting for any WS frame.
  await expect(page.locator(".app-work-fold")).toHaveCount(0);
  const liveFlag = page.locator('[data-working-cursor-flag="true"]').first();
  await expect(liveFlag).toBeVisible();
  await expect(liveFlag).toContainText("claude:1");

  await liveFlag.click();
  const popover = page.getByTestId("cursor-instance-popover");
  await expect(popover).toBeVisible();
  await expect(popover).toContainText("claude:1");
  await expect(popover).toContainText("2 actions");
  await expect(popover).toContainText("Edit");
  await expect(popover).toContainText("+1");
  await expect(popover).toContainText("−1");
  await expect(popover).toContainText("Read");
  await expect(popover).toContainText("+const next = 2;");
});
