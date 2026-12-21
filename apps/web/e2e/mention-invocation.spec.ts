import { test, expect } from "./fixtures";
import { devices, type Page } from "@playwright/test";
import { E2E_CHANNEL, E2E_NOW, E2E_SPACE, E2E_USER_SENDER,
  conversationOpened, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule, installWorkspaceStubs, releaseFixture, routeInvocationPush } from "./workspace-fixtures";

const messageId = "message-invocations";
const source = "@codex repo:LambdaLabsHQ/xmatrix review this; @claude repo:LambdaLabsHQ/xmatrix check tests. @auto model:reviewer check coverage.";
const launch = (name: string, kind: string) => ({
  launchId: `launch:${name}`, channelId: E2E_CHANNEL.id, sourceMessageId: messageId,
  targetName: name, runId: `run:${name}`, instanceId: `instance:${name}`,
  launchKind: kind, state: "connected", attempt: 0, retryable: false, createdAt: E2E_NOW,
  updatedAt: E2E_NOW, preparedAt: E2E_NOW, commandDurableAt: E2E_NOW, admittedAt: E2E_NOW,
  spawnedAt: E2E_NOW, connectedAt: E2E_NOW,
});
const codex = { ...launch("codex", "registration"), sourceMention: "@codex repo:LambdaLabsHQ/xmatrix",
  activity: { runStatus: "running", phase: "relay_register_retrying", updatedAt: E2E_NOW, hostName: "Workstation", connectionRetry: { attempt: 7 } } };
const claude = { ...launch("claude", "registration"), sourceMention: "@claude repo:LambdaLabsHQ/xmatrix",
  firstReplyAt: E2E_NOW };

const initialExecution = (state: string) => ({ id: "initial-execution", executionId: "initial-execution", revision: 2,
  sourceMessageId: messageId, sourceEntityVersion: 1, sourceInputVersion: 1, sourceBodyHash: "a".repeat(64),
  channelId: E2E_CHANNEL.id, runId: codex.runId, instanceId: codex.instanceId,
  state, inputDisposition: "submitted", startedAt: E2E_NOW, updatedAt: E2E_NOW, observedAt: E2E_NOW, runStatus: "running",
  ...(state === "completed" ? { finishedAt: E2E_NOW } : {}) });

const rejection = { invocationId: "rejected:reviewer", channelId: E2E_CHANNEL.id, sourceMessageId: messageId,
  sourceMention: "@auto model:reviewer", targetRef: "auto", code: "workspace_required",
  message: "Choose an absolute working directory or a repository for this invocation.",
  rejectedAt: E2E_NOW, evidenceExpiresAt: "2099-01-01T00:00:00Z" };

const reborn = { schemaVersion: 1, kind: "reborn", channelId: E2E_CHANNEL.id, sourceMessageId: messageId,
  sourceMessageVersion: 1, sourceMention: "@Alpha:1:reborn", sourceName: "Alpha",
  sourceOrdinal: 1, sourceInstanceId: "instance-alpha", sourceRunId: "prior-alpha", targetInstanceId: "instance-alpha",
  targetName: "Alpha", runId: "successor-alpha", createdAt: E2E_NOW,
  activity: { runStatus: "running", phase: "relay_register_retrying", updatedAt: E2E_NOW, hostName: "Workstation" } };
const handoff = { ...reborn, kind: "handoff", sourceMention: "@Beta:2:handoff:@Gamma",
  sourceName: "Beta", sourceOrdinal: 2, sourceInstanceId: "instance-beta", sourceRunId: "prior-beta",
  targetInstanceId: "instance-gamma", targetName: "Gamma", runId: "successor-gamma",
  predecessorExitedAt: E2E_NOW, handoffFencedAt: E2E_NOW,
  activity: { ...reborn.activity, phase: "turn_running", startupSteps: [{ phase: "runtime_ready", at: E2E_NOW }] } };

test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
/* A chip is plain text until its conversation's launches have loaded, and the
   message is on screen before they have; a reader taps it after to open the
   right-rail Invocation Inspector (stop/control chips keep compact popovers). */
async function openChip(chip: ReturnType<Page["locator"]>) {
  await expect(chip).toHaveAttribute("role", "button");
  await chip.click();
}
async function openPopoverChip(chip: ReturnType<Page["locator"]>) {
  await expect(chip).toHaveAttribute("aria-haspopup", "dialog");
  await chip.click();
}
function inspectorPanel(page: Page) {
  return page.getByTestId("invocation-inspector");
}

async function installInvocationFixture(page: Page, launches: unknown[], body = source, continuations: unknown[] = []) {
  const push = await routeInvocationPush(page);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "invocation-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{ messageId, channelId: E2E_CHANNEL.id, sequence: 1, body,
      sentAt: E2E_NOW, from: E2E_USER_SENDER }], hasMore: false,
  });
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", { launches, rejections: [rejection], continuations });
  return push;
}

test("formatted names and CJK brackets share the original summon boundaries", async ({ page }) => {
  const body = "**@cursor**、（@grok） **@claude**？ 用户@claude.com `@claude`";
  await installInvocationFixture(page, ["cursor", "grok"].map(name => ({
    ...launch(name, "registration"), sourceMention: `@${name}`,
  })), body);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chips = page.locator(".app-mention-invocation");
  await expect(chips.locator(".app-mention-chip-label")).toHaveText(["@cursor", "@grok"]);
  await expect(chips).toHaveCount(2);
});

test("repository baseline remains in finished invocation details with UTC and unknown evidence", async ({ page }) => {
  const baseline = { baseRef: "origin/main", baseOid: "a".repeat(40), confirmedAt: "2026-10-08T10:00:00Z",
    remote: { baseRef: "origin/trunk", baseOid: "b".repeat(40), confirmedAt: "2026-10-08T10:01:00Z" },
    relationship: "unknown" };
  const record = { ...codex, state: "connected", activity: { runStatus: "stopped", updatedAt: E2E_NOW,
    repositoryBaseline: baseline } };
  await installInvocationFixture(page, [record], codex.sourceMention);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await openChip(page.locator(".app-mention-invocation"));
  const panel = inspectorPanel(page);
  await expect(panel).toBeVisible();
  await panel.getByText("Details", { exact: true }).click();
  await expect(panel).toContainText(`origin/main @ ${baseline.baseOid}`);
  await expect(panel).toContainText("Confirmed 2026-10-08T10:00:00Z (UTC).");
  await expect(panel).toContainText(`origin/trunk @ ${baseline.remote.baseOid}`);
  await expect(panel).toContainText("Could not confirm whether the recorded base belongs to the current remote history.");
  await expect(panel).not.toContainText("recorded base is outside");
});

test("hovering a summon chip never pops a blocking overlay; click and Enter open the right-rail inspector", async ({ page }) => {
  await page.clock.install({ time: new Date(E2E_NOW) });
  await installInvocationFixture(page, [codex, claude]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation").nth(2);
  const panel = inspectorPanel(page);
  await expect(chip).toContainText("Failed");
  // Freeze after bootstrap and verify hover never opens a floating dialog or right-rail takeover.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
  await chip.hover();
  await page.clock.runFor(400);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(panel).toHaveCount(0);

  // Keyboard Enter opens the right-rail Invocation Inspector; Escape closes it.
  await chip.focus();
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("No new process was started");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);

  // Explicit click opens it, and clicking the Back button returns to Channel details.
  await chip.click();
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Back to details" }).click();
  await expect(panel).toHaveCount(0);
});

test("each mention has independent live progress and a keyboard-accessible timeline", async ({ page }) => {
  await page.clock.install({ time: new Date(E2E_NOW) });
  const push = await installInvocationFixture(page, [codex, claude]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chips = page.locator(".app-mention-invocation");
  await expect(chips).toHaveCount(3);
  await expect(page.getByText(/\d+ agents? · \d+ connected · \d+ failed/)).toHaveCount(0);
  // Startup shows the stage in progress, not "Starting" beside that stage.
  await expect(chips.nth(0)).toContainText("Connecting");
  await expect(chips.nth(0)).not.toContainText("Starting");
  await expect(chips.nth(1)).toContainText("Started");
  await expect(chips.nth(2)).toContainText("Failed");
  // The chip shows the whole expression as written, never the name alone,
  // and never clips it: the lifecycle and workspace are the author's words.
  await expect(chips.nth(0).locator(".app-mention-chip-label")).toHaveText("@codex repo:LambdaLabsHQ/xmatrix");
  await expect(chips.nth(1).locator(".app-mention-chip-label")).toHaveText("@claude repo:LambdaLabsHQ/xmatrix");
  await expect(chips.nth(2).locator(".app-mention-chip-label")).toHaveText("@auto model:reviewer");
  await expect(chips.nth(0).locator(".app-mention-chip-label")).toHaveCSS("text-overflow", "clip");
  await expect(chips.nth(0).locator(".app-mention-chip-label")).toHaveCSS("white-space", "normal");
  await openChip(chips.nth(2));
  const detail = inspectorPanel(page);
  await expect(detail).toContainText("No new process was started");
  await expect(detail).toContainText("Choose an absolute working directory");
  await page.keyboard.press("Escape");
  await chips.nth(0).scrollIntoViewIfNeeded();
  // Hovering does not open a blocking floating popover.
  await chips.nth(0).hover();
  await page.clock.runFor(300);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(detail).toHaveCount(0);
  // Clicking opens the docked right-rail inspector cleanly without blocking prose.
  await chips.nth(0).click();
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("Workstation");
  await expect(detail).toContainText("Connection attempt 7.");
  const startup = detail.getByRole("list", { name: "Invocation progress" });
  await expect(startup.locator("li[data-state=current]")).toHaveText(/^Connecting$/);
  await expect(startup).not.toContainText("Joined channel");
  await expect(startup.locator("li", { hasText: "Process started" })).toHaveAttribute("data-state", "done");
  await page.screenshot({ path: "test-results/mention-invocation-desktop.png", fullPage: true });
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
  await chips.nth(1).press("Enter");
  await expect(detail.locator("li", { hasText: "Reasoning started" })).toHaveAttribute("data-state", "done");
  await chips.nth(2).press("Enter");
  await expect(detail).toHaveCount(1);
  await expect(detail).toContainText("No new process was started");
  await page.keyboard.press("Escape");
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [{ ...codex, firstReplyAt: E2E_NOW, activity: { ...codex.activity, phase: "turn_running", wrapperReadyAt: E2E_NOW,
      startupSteps: ["cwd_ready", "relay_registered", "runtime_ready", "turn_running"].map(phase => ({ phase, at: E2E_NOW })) } }, claude],
    rejections: [rejection], executions: [initialExecution("running")],
  });
  await push();
  await expect(chips.nth(0)).toContainText("Started", { timeout: 15000 });
  await openChip(chips.nth(0));
  await expect(detail.getByRole("list", { name: "Invocation progress" }).locator("li", { hasText: "Runtime ready" })).toHaveAttribute("data-state", "done");
  await expect(detail.locator("li", { hasText: "Reasoning started" })).toHaveAttribute("data-state", "done");
  await page.screenshot({ path: "test-results/mention-invocation-working.png", fullPage: true });
  await page.keyboard.press("Escape");
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    error: "Channel not found",
  }, { status: 403 });
  await push();
  // Without launch evidence a summon keeps the words as written and claims no status.
  await expect(page.locator(".app-mention-summon-written")).toHaveCount(3, { timeout: 15000 });
  await expect(chips.locator(".app-mention-invocation-status")).toHaveCount(0);
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [codex, claude], rejections: [rejection],
  });
  await push();
  await expect(chips).toHaveCount(3, { timeout: 15000 });
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [{ ...codex, activity: { ...codex.activity, phase: "wrapper_startup_failed", runStatus: "exited" } }, claude], rejections: [rejection],
  });
  await push();
  await expect(chips.nth(0)).toContainText("Failed", { timeout: 15000 });
  await expect(chips.nth(1)).toContainText("Started");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 360, height: 800 });
  await openChip(chips.nth(0));
  const sheet = inspectorPanel(page);
  await expect(sheet).toBeVisible();
  await expect(async () => {
    const bounds = await sheet.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(800);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(360);
  }).toPass({ timeout: 5000 });
  await page.screenshot({ path: "test-results/mention-invocation-mobile.png", fullPage: true });
});

test("a started summon stays started whatever its Run does next", async ({ page }) => {
  const finished = { ...codex, activity: { ...codex.activity, phase: "turn_completed" } };
  await installInvocationFixture(page, [finished, claude]);
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", { launches: [finished, claude], executions: [initialExecution("completed")] });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation").first();
  await expect(chip).toContainText("Started");
  await expect(chip).toHaveAttribute("data-tone", "success");
  await expect(chip.locator(".app-invocation-spinner")).toHaveCount(0);
  // An open inspector highlights only the address. The gaps stay on the page.
  await chip.locator(".app-summon-condition").click();
  await expect(chip).toHaveAttribute("aria-expanded", "true");
  await expect(chip).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(chip).toHaveCSS("background-image", "none");
  await expect(chip).toHaveCSS("box-shadow", "none");
  const panel = inspectorPanel(page);
  await expect(panel.getByRole("button", { name: "Retry startup" })).toHaveCount(0);
  // Nothing about the reply or the Run's end: the summon's question is answered.
  await expect(panel).not.toContainText("reply");
  await expect(panel).not.toContainText("Unconfirmed");
  await page.screenshot({ path: "test-results/mention-invocation-execution-finished.png", fullPage: true });
  await page.keyboard.press("Escape");
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [{ ...finished, activity: { ...finished.activity, runStatus: "stopped", phase: "run_delivery_failed" } }, claude],
    rejections: [rejection], executions: [initialExecution("completed")],
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-mention-invocation").first()).toContainText("Started");
});

test("reborn and handoff phrases show their own successor without requiring current membership", async ({ page }) => {
  const push = await installInvocationFixture(page, [], `${reborn.sourceMention} restart; ${handoff.sourceMention} continue.`, [reborn, handoff]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  // A handoff draws both of its Agents as invocation chips joined by an arrow.
  const chips = page.locator(".app-mention-invocation");
  await expect(chips).toHaveCount(3);
  await expect(chips.nth(0)).toContainText("Spawning");
  await expect(chips.nth(0)).not.toContainText("Starting");
  await expect(chips.nth(0).locator(".app-mention-chip-label")).toHaveText("@Alpha:1:reborn");
  const card = page.locator(".app-mention-handoff");
  const ends = card.locator(".app-mention-invocation");
  await expect(ends.nth(0).locator(".app-mention-chip-label")).toHaveText("@Beta:2");
  await expect(ends.nth(0)).toContainText("Handed off");
  await expect(ends.nth(0)).toHaveAttribute("data-tone", "neutral");
  await expect(ends.nth(1).locator(".app-mention-chip-label")).toHaveText("@Gamma");
  await expect(ends.nth(1)).toContainText("Took over");
  await expect(ends.nth(1)).toHaveAttribute("data-tone", "success");
  await expect(card.locator(".app-handoff-arrow")).toHaveAttribute("data-tone", "success");
  await card.click();
  const panel = inspectorPanel(page);
  await expect(panel).toContainText("Handoff recorded");
  await expect(panel.getByRole("heading", { name: "@Beta → @Gamma", exact: true })).toBeVisible();
  await expect(panel).toContainText("Successor Run created");
  await expect(panel).not.toContainText("Machine accepted");
  await expect(panel.locator("li", { hasText: "Reasoning started" })).toHaveAttribute("data-state", "done");
  await page.screenshot({ path: "test-results/mention-invocation-continuations.png", fullPage: true });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 360, height: 800 });
  await card.click();
  const bounds = await panel.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(360);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(800);
  await page.screenshot({ path: "test-results/mention-invocation-continuations-mobile.png", fullPage: true });
  await page.keyboard.press("Escape");
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", { error: "Access revoked" }, { status: 403 });
  // Access is lost between reads; the next change the Hub pushes finds it gone.
  await push();
  await expect(chips).toHaveCount(0, { timeout: 15000 });
});

const handoffPick = (mention: string, name: string) => ({
  ...launch(name, "registration"),
  sourceMention: mention,
  targetName: "auto",
  routingDecision: {
    source: "jev",
    evaluatedAt: E2E_NOW,
    rows: [],
    parameters: {
      rubricVersion: "registration-parameters-v7",
      evaluatedAt: E2E_NOW,
      inputDigest: "a".repeat(64),
      selections: { model: "grok-4", effort: "high", workspaceKind: "repo", repo: "LambdaLabsHQ/xmatrix" },
      choices: [
        { key: "modelEffort", selected: "model_1", probabilities: { model_0: 0.2, model_1: 0.8 } },
        { key: "workspace", selected: "workspace_0", probabilities: { workspace_0: 1 } },
        { key: "placement", selected: "placement_stationary", probabilities: { placement_any: 0.3, placement_stationary: 0.7 } },
      ],
      harness: { inputDigest: "a".repeat(64), selected: "grok", probabilities: { grok: 0.7, claude: 0.3 } },
    },
    machine: { id: "machine:abc", name: "Workstation" },
  },
});

test("an elsewhere handoff shows the parameters Jev picked on the successor chip", async ({ page }) => {
  const autoMention = "@claude:4:handoff:@auto";
  const namedMention = "@claude:4:handoff:@grok";
  await installInvocationFixture(page, [handoffPick(autoMention, "auto"), handoffPick(namedMention, "grok")],
    `${autoMention} continue; ${namedMention} too`);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const cards = page.locator(".app-mention-handoff");
  await expect(cards).toHaveCount(2);
  const auto = cards.nth(0);
  const named = cards.nth(1);
  // Opened from history: the picks are already lit, and the arrival does not replay.
  await expect(auto.locator('[data-jev="true"]')).toHaveText([
    "harness:grok", "model:grok-4", "effort:high", "repo:LambdaLabsHQ/xmatrix",
  ]);
  await expect(auto.locator('[data-routing="true"]')).toHaveText(["machine:Workstation"]);
  await expect(auto).not.toContainText("placement:");
  await expect(auto.locator('[data-jev-arriving="true"]')).toHaveCount(0);
  await expect(auto.locator(".app-mention-invocation").nth(1)).toContainText("Starting");
  await expect(auto.locator(".app-mention-invocation").nth(1)).not.toContainText("Picking");
  await expect(auto).toHaveAttribute("aria-label", /xMatrix filled harness:grok, model:grok-4, effort:high, repo:LambdaLabsHQ\/xmatrix\. Routing filled machine:Workstation/);
  // A successor the author named is already on the chip, so harness is not drawn again.
  await expect(named.locator('[data-jev="true"]')).toHaveText([
    "model:grok-4", "effort:high", "repo:LambdaLabsHQ/xmatrix",
  ]);
  await expect(named.locator('[data-routing="true"]')).toHaveText(["machine:Workstation"]);
  await expect(named.locator(".app-mention-chip-label").nth(1)).toContainText("@grok");
  await page.setViewportSize({ width: 360, height: 800 });
  for (const card of [auto, named]) {
    const box = await card.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    const tag = await card.locator('[data-jev="true"]').last().boundingBox();
    expect(tag!.x).toBeGreaterThanOrEqual(0);
    expect(tag!.x + tag!.width).toBeLessThanOrEqual(360);
  }
});

test("a handoff that took over keeps the successor its author wrote and what xMatrix picked", async ({ page }) => {
  const mention = "@grok:1:handoff:@model:claude-fable-5-2";
  const tookOver = { ...handoff, sourceMention: mention, sourceName: "grok", sourceOrdinal: 1,
    targetName: "claude", targetHarness: "claude" };
  const picked = { ...handoffPick(mention, "claude"), routingDecision: { ...handoffPick(mention, "claude").routingDecision,
    parameters: { ...handoffPick(mention, "claude").routingDecision.parameters,
      selections: { model: "claude-fable-5-2", effort: "high", workspaceKind: "repo", repo: "LambdaLabsHQ/xmatrix" },
      harness: { inputDigest: "a".repeat(64), selected: "claude", probabilities: { claude: 1 } } } } };
  await installInvocationFixture(page, [picked], `${mention} take it from here`, [tookOver]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const successor = page.locator(".app-mention-handoff .app-mention-invocation").nth(1);
  await expect(successor).toContainText("Took over");
  // The written model is the successor address. The picks follow it.
  await expect(successor.locator(".app-summon-address")).toHaveText("@model:claude-fable-5-2");
  await expect(successor.locator(".app-summon-condition:not([data-jev]):not([data-routing])")).toHaveCount(0);
  await expect(successor.locator('[data-jev="true"]')).toHaveText(["harness:claude", "effort:high", "repo:LambdaLabsHQ/xmatrix"]);
});

test("a fresh @auto handoff stays on Picking until the picked launch arrives", async ({ page }) => {
  const mention = "@claude:4:handoff:@auto";
  await page.clock.install({ time: new Date(E2E_NOW) });
  const push = await installInvocationFixture(page, [], `${mention} continue`);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const card = page.locator(".app-mention-handoff");
  await expect(card.locator(".app-mention-invocation").nth(1)).toContainText("Picking");
  await expect(card.locator('[data-jev="true"]')).toHaveCount(0);
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [handoffPick(mention, "auto")], rejections: [], continuations: [],
  });
  await push();
  await expect(card.locator('[data-jev="true"]')).toHaveText([
    "harness:grok", "model:grok-4", "effort:high", "repo:LambdaLabsHQ/xmatrix",
  ], { timeout: 10_000 });
  await expect(card.locator('[data-routing="true"]')).toHaveText(["machine:Workstation"]);
  await expect(card.locator(".app-mention-invocation").nth(1)).toContainText("Starting");
  await expect(card.locator(".app-mention-invocation").nth(1)).not.toContainText("Picking");
});

test("a flowing handoff keeps its arrow geometry and motion on compositor surfaces", async ({ page }) => {
  await page.clock.install({ time: new Date(E2E_NOW) });
  await installInvocationFixture(page, [], "@claude:4:handoff:@auto continue");
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const arrow = page.locator('.app-handoff-arrow[data-flowing="true"]');
  await expect(arrow).toBeVisible();
  const geometry = await arrow.evaluate((element) => {
    const animations = element.getAnimations({ subtree: true });
    for (const animation of animations) animation.pause();
    const comet = element.querySelector<HTMLElement>(".app-handoff-comet")!;
    const head = element.querySelector<HTMLElement>(".app-handoff-head")!;
    const cometAnimation = comet.getAnimations()[0];
    const headAnimation = head.getAnimations()[0];
    cometAnimation.currentTime = 0;
    headAnimation.currentTime = 0;
    const box = element.getBoundingClientRect();
    const cometStart = comet.getBoundingClientRect();
    const headStart = head.getBoundingClientRect();
    cometAnimation.currentTime = 1299;
    headAnimation.currentTime = 1040;
    return {
      aspect: box.width / box.height,
      cometWidth: cometStart.width / box.width,
      cometTravel: (comet.getBoundingClientRect().x - cometStart.x) / box.width,
      headTravel: (head.getBoundingClientRect().x - headStart.x) / box.width,
      durations: animations.map((animation) => animation.effect!.getTiming().duration),
      htmlTargets: animations.every((animation) =>
        (animation.effect as KeyframeEffect).target instanceof HTMLElement),
    };
  });
  expect(geometry.aspect).toBeCloseTo(44 / 12, 1);
  expect(geometry.cometWidth).toBeCloseTo(12.1 / 44, 2);
  expect(geometry.cometTravel).toBeCloseTo(47.5 / 44, 2);
  expect(geometry.headTravel).toBeCloseTo(1.5 / 44, 2);
  expect(geometry.durations).toEqual([1300, 1300]);
  expect(geometry.htmlTargets).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => arrow.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(arrow.locator(".app-handoff-head")).toHaveCSS("opacity", "1");
});

test("invalid workspace syntax remains on its own mention beside a valid call to the same Agent", async ({ page }) => {
  const invalidAddress = "＠codex pwd:workspace:missing";
  const valid = { ...codex, sourceMention: "@codex pwd:/tmp/project" };
  await installInvocationFixture(page, [valid], `${invalidAddress} inspect; ${valid.sourceMention} continue.`);
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [valid], rejections: [{ ...rejection, invocationId: "rejected:syntax", sourceMention: invalidAddress,
      targetRef: "codex", code: "workspace_syntax_invalid",
      message: "Use an absolute working directory or a repository reference. Quote paths that contain spaces." }],
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chips = page.locator(".app-mention-invocation");
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(0)).toContainText("Failed");
  await expect(chips.nth(1)).toContainText("Connecting");
  await expect(chips.nth(1)).not.toContainText("Starting");
  await expect(chips.nth(0)).toHaveAttribute("aria-label", /^@codex pwd:workspace:missing:/);
  await openChip(chips.nth(0));
  const panel = inspectorPanel(page);
  await expect(panel).toContainText("Use an absolute working directory");
  await expect(panel.getByRole("button", { name: "Retry startup" })).toHaveCount(0);
});

test("literal examples cannot inherit the status of the same address in an active heading", async ({ page }) => {
  const address = codex.sourceMention;
  const body = [
    `\`${address}\``, `> ${address}`, `[${address}](https://example.test)`, `~~${address}~~`,
    `\\${address} and &commat;${address.slice(1)}`, `# ${address}`,
  ].join("\n\n");
  await installInvocationFixture(page, [codex], body);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-mention-invocation")).toHaveCount(1);
  await expect(page.locator(".rich-message h1 .app-mention-invocation")).toContainText("Connecting");
  for (const selector of ["blockquote", "code", "a", "del"]) {
    await expect(page.locator(`.rich-message ${selector} .app-mention-invocation`)).toHaveCount(0);
  }
});

test("long plain-text rendering preserves literal command examples", async ({ page }) => {
  const address = codex.sourceMention;
  const body = `${address} inspect\n\n\`\`\`\n${address}\n\`\`\`\n\n${"context ".repeat(8000)}`;
  await installInvocationFixture(page, [codex], body);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Show more", exact: true })).toHaveCount(0);
  await expect(page.locator(".message-plain-text")).toBeVisible();
  await expect(page.locator(".app-mention-invocation")).toHaveCount(1);
  await expect(page.locator(".message-plain-text")).toContainText("```");
});

test("a quoted workspace remains one complete invocation address", async ({ page }) => {
  const address = '@codex pwd:"/tmp/repo.v2 with spaces"';
  await installInvocationFixture(page, [{ ...codex, sourceMention: address }], `${address} inspect`);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation");
  await expect(chip).toHaveCount(1);
  await expect(chip).toHaveAttribute("aria-label", `${address}: Connecting. Show invocation details`);
  await openChip(chip);
  const panel = inspectorPanel(page);
  await panel.getByText("Details", { exact: true }).click();
  await expect(panel.locator("code")).toContainText(address);
});


test("an existing-instance mention carries no status; status belongs to a startup", async ({ page }) => {
  await installInvocationFixture(page, [], "@Alpha:1 review; @Beta:2 test.");
  const target = (name: string, ordinal: number) => ({ id: `target-${ordinal}`, channelId: E2E_CHANNEL.id,
    sourceMessageId: messageId, sourceEntityVersion: 1, sourceBodyHash: "a".repeat(64), sourceMention: `@${name}:${ordinal}`,
    targetName: name, channelInstanceId: `${ordinal}`, resolution: "resolved",
    instanceId: `instance-${ordinal}`, runId: `run-${ordinal}`, runStatus: "running", createdAt: E2E_NOW });
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [], targets: [target("Alpha", 1), target("Beta", 2)], executions: [], nextCursor: null,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".rich-message", { hasText: "@Alpha:1 review" })).toBeVisible();
  await expect(page.locator(".app-mention-invocation")).toHaveCount(0);
});

test("typed startup failures explain their stage and clear after confirmed recovery", async ({ page }) => {
  await page.clock.install({ time: new Date(E2E_NOW) });
  const failure = { code: "postgres_runtime_unavailable", stage: "relay.authenticate", originStage: "authority.request",
    diagnosticId: "diag_11111111-1111-4111-8111-111111111111", retryable: true };
  const retrying = { ...codex, activity: { ...codex.activity, operationFailure: failure,
    errorCode: failure.code, diagnosticId: failure.diagnosticId } };
  const push = await installInvocationFixture(page, [retrying], `${codex.sourceMention} inspect`);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation");
  await expect(chip).toContainText("Connecting");
  await expect(chip).not.toContainText("Starting");
  await openChip(chip);
  const panel = inspectorPanel(page);
  await expect(panel).toContainText("Checking credentials: The runtime service is temporarily unavailable.");
  await panel.getByText("Details", { exact: true }).click();
  await expect(panel).toContainText("Origin: Authority request");
  await expect(panel).toContainText(failure.diagnosticId);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.clock.runFor(100);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(393);
  await page.screenshot({ path: "test-results/mention-typed-startup-failure-mobile.png", fullPage: true });
  const box = await panel.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(393);
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [{ ...codex, activity: { runStatus: "running", phase: "runtime_ready", updatedAt: E2E_NOW,
      wrapperReadyAt: E2E_NOW } }], nextCursor: null,
  });
  await push();
  await expect(chip).toContainText("Initializing");
  await expect(chip).not.toContainText("Starting");
  await expect(panel).not.toContainText("Checking credentials");
  await expect(panel).not.toContainText(failure.diagnosticId);
});

test("inline recovery selects a saved reply and checks its receipt without rerunning the input", async ({ page }) => {
  await page.clock.install({ time: new Date(E2E_NOW) });
  const finished = { ...codex, activity: { ...codex.activity, phase: "turn_completed" } };
  await installInvocationFixture(page, [finished, claude]);
  await page.setViewportSize({ width: 393, height: 852 });
  const execution = { ...initialExecution("completed"), recoveryAvailable: true };
  const queryPattern = "**/api/xmatrix/channels/channel-general/agent-launches/query";
  const recoveryPattern = "**/executions/initial-execution/recover-reply**";
  await fixtureJson(page, "invocation-launches", queryPattern, { launches: [finished, claude], executions: [execution] });
  await fixtureJson(page, "recovery-post", recoveryPattern, { status: "completed", result: { status: "selection_required", candidates: [
    { messageId: "saved-one", createdAt: 1782864000 }, { messageId: "saved-two", createdAt: 1782864060 },
  ] } }, { method: "POST", echoRequestId: true });
  await fixtureJson(page, "unexpected-task-post", "**/api/xmatrix/channels/channel-general/messages", {}, { method: "POST" });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation").first(); await openChip(chip);
  const panel = inspectorPanel(page);
  await panel.getByRole("button", { name: "Recover saved reply", exact: true }).click();
  await expect(panel).toContainText("Choose the saved reply");
  await panel.getByRole("button", { name: /Reply from/ }).nth(1).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/mention-reply-recovery-mobile.png", fullPage: true });
  await fixtureJson(page, "recovery-post", recoveryPattern, { status: "queued" }, { method: "POST", echoRequestId: true });
  await fixtureJson(page, "recovery-get", recoveryPattern, { status: "completed", result: { status: "committed", messageId: "saved-two" } }, { method: "GET", echoRequestId: true });
  await panel.getByRole("button", { name: /Reply from/ }).nth(1).click();
  await page.clock.fastForward(1600);
  await expect.poll(async () => (await fixtureRequests(page, "recovery-get")).length).toBe(1);
  await expect(panel).toContainText("Publication confirmed");
  await fixtureJson(page, "invocation-launches", queryPattern, { launches: [finished, claude],
    executions: [{ ...execution, finalReply: { messageId: "saved-two", committedAt: E2E_NOW } }] });
  await page.clock.fastForward(2200);
  await expect(chip).toContainText("Started");
  const posts = await fixtureRequestBodies(page, "recovery-post");
  expect(posts).toHaveLength(2); expect(Object.keys(posts[0])).toEqual(["requestId"]);
  expect(posts[1].messageId).toBe("saved-two"); expect(posts[1].requestId).not.toBe(posts[0].requestId);
  expect(await fixtureRequests(page, "recovery-get")).toHaveLength(1);
  expect(await fixtureRequests(page, "unexpected-task-post")).toHaveLength(0);
});

/* The chip is an inline-flex box inside running prose, so its own baseline is
   what the sentence around it aligns against. Centring the flex line takes that
   baseline off the label's text and onto the avatar, which lifts the whole pill
   off the line — so measure the two text runs, not the pill's box. */
test("the invocation chip sits on the baseline of the prose around it", async ({ page }) => {
  // A summon stacks its status under the expression; the inline chip is a
  // continuation's (reborn or handoff), which runs inside the sentence.
  await installInvocationFixture(page, [],
    `${reborn.sourceMention} windows 你来 and more words; ${handoff.sourceMention} tail words follow it.`, [reborn, handoff]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-mention-invocation")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  const offsets = await page.evaluate(() => {
    // An empty 0px-tall inline-block sits its bottom edge directly on the CSS
    // baseline, even when two adjacent runs use different font families/sizes.
    const baselineOf = (textNode: Node) => {
      const probe = document.createElement("span");
      probe.style.cssText = "display:inline-block;width:0;height:0;overflow:hidden;vertical-align:baseline";
      textNode.parentNode!.insertBefore(probe, textNode);
      const y = probe.getBoundingClientRect().bottom;
      probe.remove();
      return y;
    };
    const firstText = (root: Node) => {
      // A walker never yields its own root, so a bare text node answers itself.
      if (root.nodeType === Node.TEXT_NODE) return root.nodeValue?.trim() ? root : null;
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walk.nextNode();
      while (node && !node.nodeValue?.trim()) node = walk.nextNode();
      return node;
    };
    // A handoff card runs inside the sentence as one unit, led by its source chip.
    return [...document.querySelectorAll(".rich-message .app-mention-handoff, " +
      ".rich-message .app-mention-invocation:not(.app-mention-handoff .app-mention-invocation)")].map((chip) => {
      const label = firstText(chip.querySelector(".app-mention-chip-label")!)!;
      // The prose continuing the sentence starts on the chip's own line; step out of
      // any inline HAST wrapper span (`data-hast-len`) to reach the following prose sibling.
      let cursor: Node | null = chip;
      let prose: ChildNode | null = cursor.nextSibling;
      while (!prose && cursor?.parentElement?.hasAttribute("data-hast-len")) {
        cursor = cursor.parentElement;
        prose = cursor.nextSibling;
      }
      while (prose && !firstText(prose)) prose = prose.nextSibling;
      const name = chip.textContent?.slice(0, 12);
      if (!prose) return { name, offset: "no prose followed this chip" };
      return { name, offset: Number((baselineOf(label) - baselineOf(firstText(prose)!)).toFixed(2)) };
    });
  });
  expect(offsets).toHaveLength(2);
  for (const measured of offsets) expect(measured).toMatchObject({ offset: 0 });
});

test("a condition-first summon keeps the first option with @ and spaces only later options and status", async ({ page }) => {
  await page.clock.install({ time: new Date(Date.parse(E2E_NOW) + 2_000) });
  const sourceMention = "@machine:Laptop model:gpt-6.3-astra";
  await installInvocationFixture(page, [], sourceMention);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".rich-message .app-mention-summon-written");
  const status = chip.getByRole("status");
  await expect(status).toContainText("Starting");
  await expect(chip.locator(".app-mention-chip-label")).toHaveText(sourceMention);
  await expect(chip.locator(".app-summon-address")).toHaveText("@machine:Laptop");
  await expect(chip.locator(".app-summon-condition")).toHaveText(["model:gpt-6.3-astra"]);
  await page.evaluate(() => document.fonts.ready);
  const spacing = await chip.evaluate((el) => {
    const pieces = Array.from(el.querySelectorAll(".app-summon-address, .app-summon-condition"));
    const rects = [...pieces, el.querySelector('[role="status"]')!].map(node => node.getBoundingClientRect());
    return {
      background: getComputedStyle(el).backgroundColor,
      fills: pieces.map(node => {
        const { backgroundColor, backgroundImage, boxShadow } = getComputedStyle(node);
        return { backgroundColor, backgroundImage, boxShadow };
      }),
      gaps: rects.slice(1).map((rect, index) => rect.left - rects[index]!.right),
    };
  });
  expect(spacing.background).toBe("rgba(0, 0, 0, 0)");
  expect(spacing.fills).toHaveLength(2);
  for (const fill of spacing.fills) {
    expect(fill.backgroundColor).toMatch(/^rgb\(/);
    expect(fill.backgroundImage).toBe("none");
    expect(fill.boxShadow).toBe("none");
  }
  expect(spacing.fills[0]).not.toEqual(spacing.fills[1]);
  for (const gap of spacing.gaps) expect(gap).toBeGreaterThanOrEqual(3);
  await expect(status).toHaveText("Starting");
});

test("a quoted condition stays with the avatar on mobile and keeps automatic picks separate", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const sourceMention = '＠machine:"My Laptop"';
  const picked = { ...handoffPick(sourceMention, "grok"), targetHarness: "grok", firstReplyAt: E2E_NOW };
  await installInvocationFixture(page, [picked], `请在这台机器上检查 ${sourceMention}`);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".rich-message .app-mention-invocation");
  await expect(chip.locator("[data-jev]").first()).toHaveText("harness:grok");
  const address = chip.locator(".app-summon-address");
  await expect(address).toHaveText(sourceMention);
  await expect(address.locator(".app-mention-chip-avatar")).toBeVisible();
  await expect(chip.locator('[data-routing="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const box = await address.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  expect(box!.height).toBeLessThan(30);
});

test("invocations render monospace highlight typography alongside prose-family status", async ({ page }) => {
  await installInvocationFixture(page, [claude],
    `${claude.sourceMention} check; ${reborn.sourceMention} restart; ${handoff.sourceMention} continue.`, [reborn, handoff]);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chips = page.locator(".rich-message .app-mention-invocation");
  await expect(chips).toHaveCount(4);
  await expect(chips.locator(".app-mention-chip-avatar-face")).toHaveCount(4);
  await expect(chips.first().locator(".app-summon-condition")).toHaveText("repo:LambdaLabsHQ/xmatrix");
  await expect(chips.first()).toContainText("Started");
  await page.evaluate(() => document.fonts.ready);
  const styles = await chips.evaluateAll((els) => {
    const font = (node: Element) => {
      const { fontFamily, fontSize, fontWeight } = getComputedStyle(node);
      return { fontFamily, fontSize, fontWeight };
    };
    return els.map((el) => {
      const address = el.querySelector(".app-summon-address")!;
      const condition = el.querySelector(".app-summon-condition");
      const cs = getComputedStyle(el);
      return {
        inHandoff: Boolean(el.closest(".app-mention-handoff")),
        display: cs.display,
        background: cs.backgroundColor,
        addressHeight: address.getBoundingClientRect().height,
        conditionHeight: condition?.getBoundingClientRect().height,
        paragraph: font(el.closest("p")!),
        address: font(address),
        conditions: Array.from(el.querySelectorAll(".app-summon-condition"), font),
        conditionKeys: Array.from(el.querySelectorAll(".app-summon-condition-key"), font),
        status: el.querySelector(".app-mention-invocation-status") ? font(el.querySelector(".app-mention-invocation-status")!) : null,
        statusStep: el.querySelector(".app-mention-invocation-step[data-state='current'], .app-mention-invocation-step[data-state='failed']")
          ? font(el.querySelector(".app-mention-invocation-step[data-state='current'], .app-mention-invocation-step[data-state='failed']")!)
          : null,
      };
    });
  });
  for (const style of styles) {
    const paragraphSize = parseFloat(style.paragraph.fontSize);
    if (!style.inHandoff) expect(style.display).toBe("inline");
    expect(style.background).toBe("rgba(0, 0, 0, 0)");
    if (style.conditionHeight !== undefined) {
      expect(Math.abs(style.addressHeight - style.conditionHeight)).toBeLessThanOrEqual(1);
    }
    for (const strong of [style.address, ...style.conditions]) {
      expect(strong.fontFamily).toContain("Cascadia Code");
      expect(Math.abs(parseFloat(strong.fontSize) - paragraphSize * 0.86)).toBeLessThanOrEqual(0.2);
      expect(strong.fontWeight).toBe("600");
    }
    for (const key of style.conditionKeys) {
      expect(key.fontFamily).toContain("Cascadia Code");
      expect(Math.abs(parseFloat(key.fontSize) - paragraphSize * 0.86)).toBeLessThanOrEqual(0.2);
      expect(key.fontWeight).toBe("500");
    }
    if (style.status) {
      expect(style.status.fontFamily).toBe(style.paragraph.fontFamily);
      expect(Math.abs(parseFloat(style.status.fontSize) - paragraphSize * 0.82)).toBeLessThanOrEqual(0.2);
      expect(style.status.fontWeight).toBe("500");
    }
    if (style.statusStep) {
      expect(style.statusStep.fontWeight).toBe("650");
    }
  }
});

test("wrapped summon highlights keep line separation and never orphan the leading avatar on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const longMention = "@codex machine:build-host-1 model:gpt-6.3-astra repo:LambdaLabsHQ/xmatrix effort:high";
  const body = `一段很长的折行测试 ${longMention} 验证连续两行高亮之间不碰撞且头像不孤立。`;
  await installInvocationFixture(page, [{ ...codex, sourceMention: longMention, firstReplyAt: E2E_NOW }], body);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".rich-message .app-mention-invocation").first();
  await expect(chip).toBeVisible();
  // During handover the opening host can be detached between resolving
  // the locator and measuring its children, returning all-zero rectangles.
  await conversationOpened(page);
  await expect(chip.locator(".app-summon-condition")).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  const geometry = await chip.evaluate((el) => {
    const rects = Array.from(el.querySelectorAll(".app-summon-address, .app-summon-condition"),
      (node) => node.getBoundingClientRect());
    const lineGaps: number[] = [];
    for (let i = 1; i < rects.length; i++) {
      if (rects[i]!.top > rects[i - 1]!.top + 5) {
        lineGaps.push(Number((rects[i]!.top - rects[i - 1]!.bottom).toFixed(2)));
      }
    }
    const avatar = el.querySelector(".app-mention-chip-avatar")!.getBoundingClientRect();
    const walk = document.createTreeWalker(el.querySelector(".app-mention-chip-label")!, NodeFilter.SHOW_TEXT);
    let firstText: Node | null = walk.nextNode();
    while (firstText && !firstText.nodeValue?.trim()) firstText = walk.nextNode();
    const range = document.createRange();
    range.selectNodeContents(firstText!);
    const headRect = range.getBoundingClientRect();
    return {
      lineGaps,
      avatarToHeadTopDiff: Number(Math.abs(avatar.top - headRect.top).toFixed(2)),
    };
  });
  expect(geometry.lineGaps.length).toBeGreaterThanOrEqual(2);
  for (const gap of geometry.lineGaps) expect(gap).toBeGreaterThanOrEqual(1);
  // Avatar stays on the exact same visual line as `@codex`.
  expect(geometry.avatarToHeadTopDiff).toBeLessThanOrEqual(6);
});


test("tagged preflight rejection shows candidate evidence without a fabricated launch", async ({ page }) => {
  const expression = '@auto repo:LambdaLabsHQ/xmatrix machine:missing';
  const body = `Please inspect: ${expression} look at this`;
  await installInvocationFixture(page, [], body);
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [], rejections: [{ ...rejection, sourceMention: expression, targetRef: 'auto', code: 'routing_no_eligible',
      message: 'No eligible environment matched this summon. No launch was allocated.', routingDecision: {
        source: 'deterministic', candidateCount: 2, evaluatedAt: E2E_NOW,
        rows: ['profile-a', 'profile-b'].map(profileId => ({ profileId, harness: 'codex', machineId: 'same-machine',
          selected: false, activeRuns: 1, maxConcurrent: 1, excluded: ['machine_mismatch'],
          quotaObservation: { status: 'stale', source: 'provider', observedAt: E2E_NOW, expiresAt: E2E_NOW } })) } }],
  });
  await page.goto('/app/personal-sspaceperso/channels/general-cchannelgen', { waitUntil: 'domcontentloaded' });
  const chip = page.locator('.rich-message .app-mention-invocation');
  await expect(chip).toHaveCount(1);
  await expect(chip.locator('.app-mention-chip-label')).toHaveText(expression);
  await expect(chip).toContainText('Failed');
  await openChip(chip);
  const panel = inspectorPanel(page);
  await expect(panel).toContainText('Rejected before launch allocation');
  await expect(panel).toContainText('No eligible environment matched this summon.');
  // The subtitle says it; the cause does not repeat it.
  await expect(panel).not.toContainText('No launch was allocated');
  await expect(panel).not.toContainText('profile-a');
  await expect(panel).not.toContainText('profile-b');
  await page.screenshot({ path: 'test-results/preflight-rejection-evidence.png', fullPage: true });
});

test("the summon chip lists every checked environment, including Grok past the old cutoff", async ({ page }) => {
  const excluded = Array.from({ length: 9 }, (_, index) => ({
    harness: index === 8 ? "grok" : "claude",
    machineId: `machine-${index}`,
    label: index === 8 ? "grok-air" : `claude-${index}`,
    machineLabel: `host-${index}`,
    activeRuns: 1,
    maxConcurrent: 1,
    selected: false,
    excluded: ["machine_unreachable"],
  }));
  const mention = "@auto repo:LambdaLabsHQ/xmatrix";
  const auto = {
    ...launch("auto", "agent_mention_spawn"),
    sourceMention: mention,
    targetName: "bobos",
    routingDecision: {
      source: "jev",
      parameters: { rubricVersion: "launch-parameters-v3", evaluatedAt: E2E_NOW, inputDigest: "a".repeat(64),
        environment: { inputDigest: "b".repeat(64), selected: "candidate_1", probabilities: { candidate_0: .2, candidate_1: .8 } },
        selections: { model: "model-B", effort: "high", workspaceKind: "repo", repo: "LambdaLabsHQ/xmatrix" },
        choices: [{ key: "modelEffort", selected: "model_1", probabilities: { model_0: .1, model_1: .9 } },
          { key: "workspace", selected: "workspace_0", probabilities: { workspace_0: 1 } }] },
      rows: [
        { harness: "codex", machineId: "machine-bobos", label: "bobos", machineLabel: "星豆号",
          remainingQuota: 8, activeRuns: 0, maxConcurrent: 1, selected: true },
        ...excluded,
      ],
    },
  };
  await installInvocationFixture(page, [auto], `${mention} explain this decision`);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation").first();
  // The chip carries Jev's choices as tags; the machine it measured is in the panel only.
  await expect(chip).not.toContainText("xMatrix chose");
  // Jev's model and effort land in the mention. The repository was already
  // written, so it is not filled a second time, and a decision opened from
  // history does not replay the arrival animation.
  const filled = chip.locator('[data-jev="true"]');
  await expect(filled).toHaveText(["model:model-B", "effort:high"]);
  await expect(chip.locator('[data-routing="true"]')).toHaveText(["machine:星豆号"]);
  await expect(chip.locator('[data-jev-arriving="true"]')).toHaveCount(0);
  await expect(chip).toHaveAttribute("aria-label", /xMatrix filled model:model-B, effort:high\. Routing filled machine:星豆号/);
  await openChip(chip);
  const panel = inspectorPanel(page);
  await expect(panel.locator("li", { hasText: "Environment selected" })).toContainText("bobos · Codex · 星豆号 · 8% left · repo LambdaLabsHQ/xmatrix");
  await expect(panel.getByRole("region", { name: "Routing summary" })).toContainText("星豆号");
  await expect(panel.getByRole("region", { name: "Routing summary" })).toContainText("model-B · high");
  await expect(panel.getByRole("region", { name: "Routing summary" })).toContainText("LambdaLabsHQ/xmatrix");
  await panel.getByText("Candidates (10)", { exact: true }).click();
  const candidates = panel.getByRole("list", { name: "Candidate environments" });
  await expect(candidates).toContainText("grok-air");
  await expect(candidates).toContainText("claude-0");
  await expect(candidates.locator(":scope > li")).toHaveCount(10);
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(async () => {
    const box = await panel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(393);
  }).toPass({ timeout: 5000 });
});

test("a refusal notice hides environments outside explicit constraints", async ({ page }) => {
  const rows = Array.from({ length: 10 }, (_, index) => ({
    harness: index === 9 ? "grok" : "codex",
    machineId: `machine-${index}`,
    label: index === 9 ? "grok-air" : `codex-${index}`,
    machineLabel: `host-${index}`,
    activeRuns: 1,
    maxConcurrent: 1,
    selected: false,
    excluded: index === 9 ? ["machine_unreachable"] : ["machine_mismatch"],
  }));
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "routing-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [{
      messageId: "notice-routing", channelId: E2E_CHANNEL.id, sequence: 1,
      body: "No eligible environment matched this summon. No Agent was started.\n\ncodex-0 · Codex · host-0: at capacity",
      sentAt: E2E_NOW,
      from: { kind: "user", label: "xMatrix", userId: "system", email: "system@xmatrix.test" },
      metadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
        routingDecision: { source: "deterministic", rows } },
    }],
    hasMore: false,
  });
  await fixtureJson(page, "routing-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [], rejections: [], continuations: [], nextCursor: null,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const proof = page.getByTestId("routing-decision-proof");
  await expect(proof).toBeVisible();
  await proof.locator(":scope > summary").click();
  await expect(page.locator(".app-routing-row")).toHaveCount(1);
  await expect(page.getByText("codex-0", { exact: true })).toHaveCount(0);
  await expect(page.getByText("grok-air")).toBeVisible();
  await expect(page.locator(".app-message-timeline").getByText("No eligible environment matched this summon. No Agent was started.")).toBeVisible();
  await expect(page.locator(".app-message-timeline").getByText("codex-0 · Codex · host-0: at capacity")).toHaveCount(0);
});

for (const denied of [false, true]) test(`the panel ${denied ? 'says Jev decisions are private' : "shows what Jev read and answered"}`, async ({ page }) => {
  await installInvocationFixture(page, [codex]);
  const pattern = '**/api/xmatrix/channels/channel-general/messages/message-invocations/decision-evidence**';
  await fixtureJson(page, 'decision-records', pattern, denied ? { error: 'not found' } : { records: [
    { refId: 'decision:one:started', createdAt: E2E_NOW, encodedBytes: 900 },
    { refId: 'decision:one:succeeded', createdAt: E2E_NOW, encodedBytes: 300 },
  ], nextCursor: null, retentionDays: 30 }, { status: denied ? 404 : 200 });
  if (!denied) {
    await fixtureJson(page, 'decision-input', `${pattern}?refId=decision%3Aone%3Astarted`, {
      version: 1, decisionId: 'one', status: 'started', at: E2E_NOW, invocationId: messageId,
      input: { state: { message: source, channelContext: { hierarchy: [{ name: 'general' }],
        messages: [{ sentAt: E2E_NOW, body: 'CI is red on main' }], historyTruncated: false } },
      questions: { modelEffort: { type: 'choice', instructions: 'Select a supported model and effort pair.', criteria: {
        model_0: JSON.stringify({ model: 'gpt-5.5', description: 'Frontier model', effort: 'high' }),
        model_1: JSON.stringify({ model: '', default: true }),
      } } } },
    });
    await fixtureJson(page, 'decision-answer', `${pattern}?refId=decision%3Aone%3Asucceeded`, {
      version: 1, decisionId: 'one', status: 'succeeded', at: E2E_NOW, invocationId: messageId,
      answers: { modelEffort: { choice: 'model_0', probabilities: { model_0: .82, model_1: .18 } } },
    });
  }
  await page.goto('/app/personal-sspaceperso/channels/general-cchannelgen', { waitUntil: 'domcontentloaded' });
  await openChip(page.locator('.app-mention-invocation').first());
  const panel = inspectorPanel(page);
  if (denied) {
    await panel.getByText('Details', { exact: true }).click();
    await expect(panel).toContainText("Routing decisions are visible only to the summoning user.");
    return;
  }
  // Layer 1 shows chosen Model immediately; Layer 3 reveals alternative choices and Jev input on demand.
  await expect(panel.getByRole('region', { name: 'Routing summary' })).toContainText('gpt-5.5 · high');
  await expect(panel.getByRole('region', { name: 'Routing summary' })).toContainText('82%');
  await panel.getByText('Routing choices (1)', { exact: true }).click();
  const answer = panel.getByRole('list', { name: 'Model options' });
  await expect(answer.locator('li[data-selected]')).toContainText('gpt-5.5 · high');
  await expect(answer.locator('li[data-selected]')).toContainText('82%');
  await expect(answer.locator('li:not([data-selected])', { hasText: 'Harness default' })).toContainText('18%');
  await expect(panel.getByRole('list', { name: 'Invocation progress' })).not.toContainText('Read as a request');
  await panel.getByText('Details', { exact: true }).click();
  await panel.getByText('Routing input', { exact: true }).click();
  await expect(panel).toContainText(source);
  await expect(panel).toContainText('1 earlier message in #general');
  await expect(panel).toContainText('CI is red on main');
  await expect(panel.getByRole('link', { name: 'input' })).toHaveAttribute('href', /refId=decision%3Aone%3Astarted/);
});

test('a historical parameter failure shows its retained cause before raw records', async ({ page }) => {
  const mention = '@auto repo:LambdaLabsHQ/xmatrix';
  await installInvocationFixture(page, [], `${mention} fix tests`);
  await fixtureJson(page, 'parameter-rejection', '**/api/xmatrix/channels/channel-general/agent-launches/query', {
    launches: [], rejections: [{ ...rejection, invocationId: `routing-preflight:${messageId}:0`,
      sourceMention: mention, targetRef: 'auto', code: 'routing_parameter_selection_failed',
      message: 'Launch parameter selection failed. No launch was allocated.',
      routingDecision: { source: 'jev', rows: [{ harness: 'claude', machineId: 'machine-1',
        label: 'claude', machineLabel: 'Legend Mac', activeRuns: 3, selected: true }] } }],
  });
  const pattern = '**/api/xmatrix/channels/channel-general/messages/message-invocations/decision-evidence**';
  await fixtureJson(page, 'historical-decision-list', pattern, { records: [
    { refId: 'decision:one:failed', createdAt: E2E_NOW, encodedBytes: 120 },
    { refId: 'decision:later:failed', createdAt: new Date(Date.parse(E2E_NOW) + 10_000).toISOString(), encodedBytes: 120 },
  ], nextCursor: null, retentionDays: 30 });
  await fixtureJson(page, 'historical-failure-detail', `${pattern}?refId=decision%3Aone%3Afailed`, {
    status: 'failed', invocationId: `auto:${messageId}:0`, reason: 'invalid_answer', code: 'invalid_answer',
    answerFailure: { questionKey: 'workspace', issue: 'choice_not_offered' },
  });
  await fixtureJson(page, 'later-failure-detail', `${pattern}?refId=decision%3Alater%3Afailed`, {
    status: 'failed', invocationId: `auto:${messageId}:0`, reason: 'provider_error', code: 'jev_rate_limited',
  });
  await page.goto('/app/personal-sspaceperso/channels/general-cchannelgen', { waitUntil: 'domcontentloaded' });
  await openChip(page.locator('.app-mention-invocation').first());
  const panel = inspectorPanel(page);
  await expect(panel).toContainText('Cause: xMatrix\'s "workspace" answer selected an option that was not offered.');
  await expect(panel.getByRole('region', { name: 'Routing summary' })).toContainText('Legend Mac');
  await expect(panel).not.toContainText('Process startup is confirmed separately');
  await expect(panel.getByText('Candidates (1)')).toBeVisible();
});

/* The reported incident: Jev chose an environment the visible rows no longer
   show, the Agent replied, then its Run was stopped. The panel read "Stopped",
   "No Agent was started. 0 environments were checked." above a process that
   had started and replied. */
test("a started summon never claims no Agent was started", async ({ page }) => {
  const mention = "@claude repo:LambdaLabsHQ/xmatrix";
  const stopped = { ...launch("claude", "agent_mention_spawn"), sourceMention: mention, firstReplyAt: E2E_NOW,
    activity: { runStatus: "stopped", updatedAt: E2E_NOW, hostName: "build01", startupSteps: [{ phase: "cwd_ready", at: E2E_NOW }] },
    routingDecision: { source: "jev", evaluatedAt: E2E_NOW, rows: [{ harness: "claude", machineId: "machine-other",
      activeRuns: 0, selected: false, excluded: ["machine_mismatch"] }] } };
  await installInvocationFixture(page, [stopped], `${mention} look`);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation");
  await expect(chip).toContainText("Started");
  await openChip(chip);
  const panel = inspectorPanel(page);
  await panel.getByText("Details", { exact: true }).click();
  await expect(panel).not.toContainText("No Agent was started");
  await expect(panel).not.toContainText("environments were checked");
  await expect(panel).not.toContainText("Stopped");
  await expect(panel).not.toContainText("Unconfirmed");
  for (const label of ["Machine accepted", "Process started", "Joined channel", "Runtime ready"]) {
    await expect(panel.getByRole("list", { name: "Invocation progress" }).locator("li", { hasText: label })).toHaveAttribute("data-state", "done");
  }
  await page.screenshot({ path: "test-results/mention-invocation-started-incident.png" });
});

const stopReceipt = (phase: "accepted" | "confirmed") => ({
  stopId: `message-invocations:run-claude`, channelId: E2E_CHANNEL.id, sourceMessageId: messageId,
  runId: "run-claude", targetName: "claude", instanceOrdinal: "1", machineName: "build-box-1",
  phase, requestedAt: E2E_NOW, ...(phase === "confirmed" ? { confirmedAt: E2E_NOW } : {}),
});

/** One stop command on the channel, with the receipt query this test names. */
async function openStopChip(page: Page, body: string, stops: unknown[], fixtureName: string) {
  await installInvocationFixture(page, [], body);
  await fixtureJson(page, fixtureName, "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [], stops,
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  return page.locator(".app-mention-invocation");
}

test("a confirmed stop sits on the command instead of another message", async ({ page }) => {
  const chip = await openStopChip(page, "@claude:1:stop", [stopReceipt("confirmed")], "stop-receipts");
  await expect(chip).toHaveCount(1);
  await expect(chip).toContainText("@claude:1:stop");
  await expect(chip).toContainText("Stopped");
  await expect(chip).toHaveAttribute("data-tone", "success");
  await expect(page.locator(".app-intent-reading-label")).toHaveCount(0);
  await expect(page.getByText("Stop requested for")).toHaveCount(0);
  await openPopoverChip(chip);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("The Machine confirmed the process tree is terminated.");
  await expect(dialog).toContainText("build-box-1");
  await expect(dialog).toContainText("Stopped");
  await page.screenshot({ path: "test-results/mention-stop-confirmed-desktop.png" });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 360, height: 800 });
  await openPopoverChip(chip);
  await expect(dialog).toBeVisible();
  await expect(async () => {
    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(360);
  }).toPass({ timeout: 5000 });
  await page.screenshot({ path: "test-results/mention-stop-confirmed-mobile.png" });
});

test("a stop's reason stays prose beside the command chip", async ({ page }) => {
  const chip = await openStopChip(page, "@claude:1:stop two agents took the same work", [stopReceipt("confirmed")], "stop-receipts-reason");
  await expect(chip).toContainText("Stopped");
  await expect(chip).toContainText("@claude:1:stop");
  await expect(chip).not.toContainText("two agents took the same work");
  await expect(chip.locator("xpath=ancestor::p[1]")).toContainText("two agents took the same work");
  await page.screenshot({ path: "test-results/mention-stop-reason.png" });
});

test("an accepted stop says Stopping until the Machine confirms it", async ({ page }) => {
  const chip = await openStopChip(page, "@claude:1:stop", [stopReceipt("accepted")], "stop-receipts-accepted");
  await expect(chip).toContainText("Stopping");
  await expect(chip.locator(".app-invocation-spinner")).toBeVisible();
  await expect(page.locator(".app-intent-reading-label")).toHaveCount(0);
  await openPopoverChip(chip);
  await expect(page.getByRole("dialog")).toContainText("Waiting for the Machine to confirm the process has terminated.");
});

/* After "Starting", the parameters Jev chose enter the mention one per
   beat, in the order it chose them. One not yet revealed is not drawn at all,
   so the chip grows with each instead of holding empty space. */
test("Jev's choices enter the mention one by one, taking no space before they arrive", async ({ page }) => {
  await page.clock.install({ time: new Date(Date.parse(E2E_NOW) + 2_000) });
  const mention = "@auto";
  const auto = { ...launch("auto", "agent_mention_spawn"), sourceMention: mention, targetName: "bobos",
    routingDecision: { source: "jev", parameters: { rubricVersion: "registration-parameters-v7", evaluatedAt: E2E_NOW, inputDigest: "a".repeat(64),
      harness: { inputDigest: "b".repeat(64), selected: "codex", probabilities: { codex: .77, claude: .23 } },
      selections: { model: "gpt-5.5", effort: "high", workspaceKind: "repo", repo: "LambdaLabsHQ/xmatrix" },
      choices: [{ key: "modelEffort", selected: "model_0", probabilities: { model_0: .68, model_1: .32 } },
        { key: "workspace", selected: "workspace_0", probabilities: { workspace_0: 1 } }] },
      rows: [{ harness: "codex", machineId: "machine-bobos", label: "bobos", machineLabel: "build01", activeRuns: 0, selected: true }] } };
  const push = await installInvocationFixture(page, [], `${mention} fix the flaky registration tests`);
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query",
    { launches: [], rejections: [], continuations: [] });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".app-mention-summon-written")).toContainText("Starting");
  await page.clock.pauseAt(new Date(Date.parse(E2E_NOW) + 20_000));
  await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query",
    { launches: [auto], rejections: [], continuations: [] });
  await push();
  const chip = page.locator(".app-mention-invocation").first();
  const filled = chip.locator('[data-jev="true"]');
  // Step the clock in small slices until the decision lands, so the reveal's own beats stay ahead.
  for (let step = 0; step < 300 && await filled.count() === 0; step++) await page.clock.runFor(50);
  await expect(filled).toHaveText(["harness:codex"]);
  const first = (await chip.boundingBox())!.width;
  await page.clock.runFor(260);
  await expect(filled).toHaveText(["harness:codex", "model:gpt-5.5"]);
  expect((await chip.boundingBox())!.width).toBeGreaterThan(first);
  await page.clock.runFor(520);
  await expect(filled).toHaveText(["harness:codex", "model:gpt-5.5", "effort:high", "repo:LambdaLabsHQ/xmatrix"]);
  // Routing binds the Machine after Jev has chosen, so its tag enters last.
  await expect(chip.locator('[data-routing="true"]')).toHaveCount(0);
  await page.clock.runFor(260);
  await expect(chip.locator('[data-routing="true"]')).toHaveText("machine:build01");
  await page.clock.runFor(800);
  await expect(chip.locator('[data-jev-arriving="true"]')).toHaveCount(0);
  await expect(filled).toHaveCount(4);
  // After the parameters the chip says what is happening now, in its -ing word;
  // not the name of a step, nor which machine was chosen.
  const status = chip.locator(".app-mention-invocation-status");
  await expect(status).toHaveText(/Connecting$/);
  await expect(status).not.toContainText("Joined channel");
  await expect(chip).not.toContainText("xMatrix chose");
});

const autoMessageId = "message-auto";
const autoBody = "@auto fix the flaky login test";
const fitLevels = ["Unsuitable: it lacks a capability this work needs, or its description says to avoid this kind of work.",
  "Capable: nothing specific makes it a better fit for this work than another agent. A harness known only by its name is here.",
  "Strong fit: its description, its models or the discussion give a concrete reason it suits this work.",
  "Asked for: the message or the discussion explicitly wants this agent to do the work."];
const fitQuestion = (harness: string) => ({ type: "score", instructions: `Rate how well the one harness below suits the work. Harness: ${JSON.stringify({ harness, descriptions: [], models: [] })}`, criteria: fitLevels });
const placementNetwork = { observedAt: E2E_NOW, target: "cloudflare-speed", protocol: "https", attempts: 10, failures: 0,
  latencyMedianMs: 50, latencyP95Ms: 100, jitterMs: 12,
  packetLoss: { protocol: "icmp", target: "1.1.1.1", sent: 100, received: 99 },
  download: { observedAt: E2E_NOW, bytes: 1_000_000, durationMs: 100, mbps: 80, shortSample: true },
  upload: { observedAt: E2E_NOW, bytes: 1_000_000, durationMs: 1000, mbps: 8, shortSample: false, loadedLatencyMs: 200 } };
const autoParameters = { rubricVersion: "registration-parameters-v10", evaluatedAt: E2E_NOW, inputDigest: "a".repeat(64),
  fit: { inputDigest: "b".repeat(64), scores: {
    codex: { score: 0.97, probabilities: { 0: 0.2, 1: 0.71, 2: 0.02, 3: 0.07 } },
    claude: { score: 2.05, probabilities: { 0: 0.1, 1: 0.32, 2: 0.01, 3: 0.57 } },
    opencode: { score: 0.77, probabilities: { 0: 0.34, 1: 0.59, 2: 0.02, 3: 0.05 } } } },
  placement: { profile: "balanced", ranking: [
    { harness: "codex", machineId: "m-idle", machineName: "build-idle", fit: 0.323, headroom: 0.85, frontier: true, utility: 0.324, network: placementNetwork, networkQuality: 1 },
    { harness: "claude", machineId: "m-busy", machineName: "build-busy", fit: 0.683, headroom: -0.045, frontier: true, utility: -0.044 },
    { harness: "opencode", machineId: "m-grok", machineName: "grok-box", fit: 0.257, headroom: 0.411, frontier: false, utility: 0.258 },
    { harness: "codex", machineId: "m-busy", machineName: "build-busy", fit: 0.323, headroom: -0.045, frontier: false, utility: -0.044 }] },
  intent: { source: "jev", selected: "summon", probabilities: { summon: 0.96, explanation: 0.04 } },
  selections: { workspaceKind: "repo", repo: "LambdaLabsHQ/xmatrix" },
  choices: [{ key: "workspace", selected: "workspace_0", probabilities: { workspace_0: 1 } }] };
const autoLaunch = { launchId: "launch:auto", channelId: E2E_CHANNEL.id, sourceMessageId: autoMessageId, targetName: "codex",
  runId: "run:auto", instanceId: "instance:auto", launchKind: "registration", state: "connected", attempt: 0, retryable: false,
  createdAt: E2E_NOW, updatedAt: E2E_NOW, preparedAt: E2E_NOW, commandDurableAt: E2E_NOW, admittedAt: E2E_NOW,
  spawnedAt: E2E_NOW, connectedAt: E2E_NOW, firstReplyAt: E2E_NOW, sourceMention: "@auto",
  activity: { runStatus: "running", phase: "turn_running", updatedAt: E2E_NOW, hostName: "build-idle" },
  routingDecision: { source: "jev", parameters: autoParameters, rows: [], machine: { id: "m-idle", name: "build-idle" } } };

for (const mobile of [false, true]) test(`@auto shows the Agent, machine and measured network without overflow on ${mobile ? "mobile" : "desktop"}`, async ({ page }) => {
  await page.setViewportSize(mobile ? { width: 393, height: 852 } : { width: 1280, height: 900 });
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL, messageCount: 1, historyHeadSequence: 1 }] });
  await fixtureJson(page, "h", "**/api/xmatrix/channels/channel-general/history**", { messages: [{ messageId: autoMessageId, channelId: E2E_CHANNEL.id,
    sequence: 1, body: autoBody, sentAt: E2E_NOW, from: E2E_USER_SENDER }], hasMore: false });
  await fixtureJson(page, "l", "**/api/xmatrix/channels/channel-general/agent-launches/query", { launches: [autoLaunch], rejections: [], continuations: [] });
  const pattern = `**/api/xmatrix/channels/channel-general/messages/${autoMessageId}/decision-evidence**`;
  await fixtureJson(page, "d", pattern, { records: [{ refId: "decision:one:started", createdAt: E2E_NOW, encodedBytes: 900 },
    { refId: "decision:one:succeeded", createdAt: E2E_NOW, encodedBytes: 300 }], nextCursor: null, retentionDays: 30 });
  await fixtureJson(page, "di", `${pattern}?refId=decision%3Aone%3Astarted`, { version: 1, decisionId: "one", status: "started", at: E2E_NOW,
    input: { state: { message: autoBody, summon: { text: "@auto", start: 0, end: 5, authorKind: "user" } }, questions: {
      intent: { type: "choice", instructions: "Is the author asking?", criteria: { summon: "Asks for work", explanation: "Explains" } },
      workspace: { type: "choice", instructions: "Choose a location", criteria: { workspace_0: JSON.stringify({ reference: "repo:x", repo: "LambdaLabsHQ/xmatrix", description: "" }) } },
      fit_0: fitQuestion("claude"), fit_1: fitQuestion("codex"), fit_2: fitQuestion("opencode") } } });
  await fixtureJson(page, "da", `${pattern}?refId=decision%3Aone%3Asucceeded`, { version: 1, decisionId: "one", status: "succeeded", at: E2E_NOW,
    model: "typesafe-ai/jev", answers: { intent: { choice: "summon", probabilities: { summon: 0.96, explanation: 0.04 } },
      workspace: { choice: "workspace_0", probabilities: { workspace_0: 1 } },
      fit_0: { score: 2.05, probabilities: autoParameters.fit.scores.claude.probabilities },
      fit_1: { score: 0.97, probabilities: autoParameters.fit.scores.codex.probabilities },
      fit_2: { score: 0.77, probabilities: autoParameters.fit.scores.opencode.probabilities } } });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await openChip(page.locator(".app-mention-invocation").first());
  const panel = inspectorPanel(page);
  const summary = panel.getByRole("region", { name: "Routing summary" });
  await expect(summary).toBeVisible();
  await expect(summary).toContainText("build-idle");
  await expect(summary).toContainText("85% room");
  await expect(summary).toContainText("claude fits better, but build-busy is overloaded");
  // Raw multi-line network telemetry is folded until a candidate row is expanded.
  await expect(panel.getByText(/ICMP loss 1\.0%/)).toBeHidden();
  await expect(panel.getByRole("list", { name: "Invocation progress" })).not.toContainText("Machine selected");
  await panel.getByText("Candidates (4)", { exact: true }).click();
  const candidates = panel.getByRole("list", { name: "Candidate environments" });
  await expect(candidates.locator(":scope > li")).toHaveCount(4);
  const firstCandidate = candidates.locator(":scope > li").first();
  await expect(firstCandidate).toContainText("build-idle");
  await expect(candidates.locator(":scope > li").nth(1)).toContainText("build-busy");
  await firstCandidate.locator("summary").click();
  await expect(firstCandidate).toContainText("Capable · 85% room");
  await expect(firstCandidate).toContainText("Cloudflare HTTPS p50/p95 50 ms/100 ms");
  await expect(firstCandidate).toContainText("ICMP loss 1.0% (100 ICMP probes)");
  await expect(firstCandidate).toContainText("↓ 80.0 Mbps (short sample)");
  await expect(firstCandidate).toContainText("↑ 8.0 Mbps");
  await expect(firstCandidate).toContainText("loaded RTT ↓ unknown / ↑ 200 ms");
  expect(await firstCandidate.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
    "network measurements fit the right-rail width").toBe(true);
});

function boundAntigravityLaunch(launchId: string, sourceMessageId: string, updatedAt: string) {
  return {
    launchId,
    channelId: E2E_CHANNEL.id,
    sourceMessageId,
    targetName: "antigravity",
    targetHarness: "antigravity",
    runId: `run:${launchId}`,
    instanceId: `${E2E_CHANNEL.id}:1`,
    launchKind: "registration",
    state: "connected",
    attempt: 0,
    retryable: false,
    createdAt: E2E_NOW,
    updatedAt,
    preparedAt: E2E_NOW,
    commandDurableAt: E2E_NOW,
    admittedAt: E2E_NOW,
    spawnedAt: E2E_NOW,
    connectedAt: updatedAt,
    firstReplyAt: updatedAt,
    sourceMention: "@antigravity",
    activity: { runStatus: "running", phase: "turn_running", updatedAt, hostName: "build-box" },
  };
}

test("edited birthplace message with bound :N keeps summon chip, condition highlights, and invocation details", async ({ page }) => {
  const editedAt = "2026-09-13T00:00:11.000Z";
  const boundMessageId = "message-bound-ordinal";
  const fallbackMessageId = "message-bound-fallback";
  const plainMentionMessageId = "message-plain-ordinal";
  const boundLaunch = boundAntigravityLaunch("launch:bound:1", boundMessageId, editedAt);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 3, lastMessageSequence: 3, historyHeadSequence: 3, updatedAt: editedAt }],
  });
  await fixtureJson(page, "bound-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: boundMessageId,
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "编号推导出来之后，高亮保留。 @antigravity:1 machine:build-box model:gemini-4-neon-high",
        sentAt: E2E_NOW,
        editedAt,
        entityVersion: 2,
        from: E2E_USER_SENDER,
      },
      {
        messageId: fallbackMessageId,
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: "未返回 launch 时依然保留条件高亮。 @antigravity:2 machine:build-box model:gemini-4-neon-high",
        sentAt: E2E_NOW,
        editedAt,
        entityVersion: 2,
        from: E2E_USER_SENDER,
      },
      {
        messageId: plainMentionMessageId,
        channelId: E2E_CHANNEL.id,
        sequence: 3,
        body: "@antigravity:1 看这里",
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });
  await fixtureJson(page, "bound-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [boundLaunch],
    rejections: [],
    continuations: [],
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });

  // 1. Edited birthplace block with bound `:1` keeps invocation chip + both condition highlights + popover details.
  const boundMsg = page.locator(`[id="message:${boundMessageId}"]`);
  const boundChip = boundMsg.locator(".app-mention-invocation");
  await expect(boundChip).toHaveCount(1);
  await expect(boundChip.locator(".app-mention-chip-label")).toHaveText(
    "@antigravity:1 machine:build-box model:gemini-4-neon-high",
  );
  await expect(boundChip.locator(".app-summon-condition")).toHaveText([
    "machine:build-box",
    "model:gemini-4-neon-high",
  ]);
  await expect(boundChip).not.toContainText("Started");
  await openChip(boundChip);
  await expect(inspectorPanel(page)).toContainText("@antigravity:1");
  await expect(inspectorPanel(page)).toContainText("build-box");
  await page.keyboard.press("Escape");

  // 2. Bound declaration with conditions still highlights conditions even when no launch record is present, without flashing Starting.
  const fallbackMsg = page.locator(`[id="message:${fallbackMessageId}"]`);
  const fallbackChip = fallbackMsg.locator(".app-mention-invocation");
  await expect(fallbackChip).toHaveCount(1);
  await expect(fallbackChip.locator(".app-summon-condition")).toHaveText([
    "machine:build-box",
    "model:gemini-4-neon-high",
  ]);
  await expect(fallbackChip).not.toContainText("Starting");

  // 3. Bare `@antigravity:1` outside its birthplace block never becomes an invocation chip.
  const plainMsg = page.locator(`[id="message:${plainMentionMessageId}"]`);
  await expect(plainMsg.locator(".app-mention-invocation")).toHaveCount(0);
});

test("multi-paragraph split blocks preserve summon highlights and document-absolute comment passage offsets", async ({ page }) => {
  const editedAt = "2026-09-13T00:00:11.000Z";
  const multiParagraphId = "message-multi-paragraph-summon";
  const repeatedParagraphId = "message-repeated-paragraphs";
  const multiBody = "有没有什么做小红书 AI 搜索的站\n\n@antigravity:1 machine:build-box model:gemini-4-neon";
  const repeatedBody = "Repeated paragraph\n\nMiddle @antigravity:1 machine:build-box\n\nRepeated paragraph";
  const boundLaunch = boundAntigravityLaunch("launch:multi:1", multiParagraphId, editedAt);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2, historyHeadSequence: 2, updatedAt: editedAt }],
  });
  await fixtureJson(page, "multi-paragraph-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: multiParagraphId,
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: multiBody,
        sentAt: E2E_NOW,
        editedAt,
        entityVersion: 2,
        from: E2E_USER_SENDER,
      },
      {
        messageId: repeatedParagraphId,
        channelId: E2E_CHANNEL.id,
        sequence: 2,
        body: repeatedBody,
        sentAt: E2E_NOW,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });
  await fixtureJson(page, "multi-paragraph-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [boundLaunch],
    rejections: [],
    continuations: [],
  });
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });

  const multiMsg = page.locator(`[id="message:${multiParagraphId}"]`);
  const multiChip = multiMsg.locator(".app-mention-invocation");
  await expect(multiChip).toHaveCount(1);
  await expect(multiChip.locator(".app-mention-chip-label")).toHaveText(
    "@antigravity:1 machine:build-box model:gemini-4-neon",
  );
  await expect(multiChip.locator(".app-summon-condition")).toHaveText([
    "machine:build-box",
    "model:gemini-4-neon",
  ]);
  const multiPassages = await multiMsg.locator("p[data-comment-passage]").evaluateAll(
    (nodes) => nodes.map((node) => node.getAttribute("data-comment-passage")),
  );
  const summonStart = multiBody.indexOf("@antigravity:1");
  expect(multiPassages).toEqual([
    `0:${multiBody.indexOf("\n\n")}`,
    `${summonStart}:${multiBody.length}`,
  ]);

  const repeatedMsg = page.locator(`[id="message:${repeatedParagraphId}"]`);
  await expect(repeatedMsg.locator(".app-mention-invocation .app-summon-condition")).toHaveText(["machine:build-box"]);
  const repeatedPassages = await repeatedMsg.locator("p[data-comment-passage]").evaluateAll(
    (nodes) => nodes.map((node) => node.getAttribute("data-comment-passage")),
  );
  const middleStart = repeatedBody.indexOf("Middle @antigravity:1");
  const middleEnd = middleStart + "Middle @antigravity:1 machine:build-box".length;
  const thirdStart = repeatedBody.lastIndexOf("Repeated paragraph");
  expect(repeatedPassages).toEqual([
    `0:${"Repeated paragraph".length}`,
    `${middleStart}:${middleEnd}`,
    `${thirdStart}:${repeatedBody.length}`,
  ]);
});

async function typeLiveSummon(page: Page, body: string) {
  const push = await routeInvocationPush(page);
  const committedId = "message-live-enter-summon";
  const nowIso = new Date().toISOString();
  const baseMessage = {
    messageId: "message-existing-1",
    channelId: E2E_CHANNEL.id,
    sequence: 1,
    body: "Existing context",
    sentAt: E2E_NOW,
    from: E2E_USER_SENDER,
  };
  const committedMessage = {
    messageId: committedId,
    channelId: E2E_CHANNEL.id,
    sequence: 2,
    entityVersion: 1,
    body,
    sentAt: nowIso,
    from: E2E_USER_SENDER,
  };

  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1 }],
  });
  await fixtureJson(page, "live-enter-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [baseMessage],
    hasMore: false,
  });
  await fixtureJson(page, "live-enter-post", "**/api/xmatrix/channels/channel-general/messages", {
    message: { ...committedMessage, body: body.startsWith("@") ? body.trim() : body[0] },
  }, { method: "POST", status: 201 });
  await fixtureRule(page, {
    id: "live-enter-patch", method: "PATCH",
    pattern: `**/api/xmatrix/channels/channel-general/messages/${committedId}`,
    responder: { kind: "messageEdit", message: { ...committedMessage, entityVersion: 2 } },
  });
  await fixtureJson(page, "live-enter-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [],
    rejections: [],
    continuations: [],
  });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Write in document" }).click();
  const tailWrap = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor-wrap]');
  const tailEditor = tailWrap.locator("[data-live-block-editor]");
  await expect(tailEditor).toBeVisible();
  await tailEditor.click();
  await page.keyboard.type(body);

  return { push, committedId, nowIso, tailWrap, tailEditor };
}

for (const spaced of [false, true]) test(`typing after a summon ${spaced ? "with" : "without"} a space keeps IME text still through startup and autosave`, async ({ page }) => {
  const body = spaced ? "@antigravity model:gemini-4-neon" : "@antigravity";
  const { push, committedId, nowIso, tailEditor } = await typeLiveSummon(page, body);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  const chip = tailEditor.locator(".app-mention-invocation");
  await expect(chip).toContainText("Starting");
  await expect(tailEditor).toHaveAttribute("data-live-block-id", committedId);
  await page.evaluate(() => document.fonts.ready);
  const startingSlack = await chip.evaluate((el) => {
    const status = el.querySelector(".app-mention-invocation-status")!;
    const statusRect = status.getBoundingClientRect();
    const firstRect = status.firstElementChild!.getBoundingClientRect();
    const lastRect = status.lastElementChild!.getBoundingClientRect();
    const chipRect = el.getBoundingClientRect();
    const chipPaddingRight = parseFloat(getComputedStyle(el).paddingRight);
    const labelWeight = getComputedStyle(el.querySelector(".app-intent-reading-label")!).fontWeight;
    return {
      minWidth: getComputedStyle(status).minWidth,
      innerSlackPx: Number((statusRect.width - (lastRect.right - firstRect.left)).toFixed(2)),
      trailingPadDiffPx: Number(((chipRect.right - statusRect.right) - chipPaddingRight).toFixed(2)),
      labelWeight,
    };
  });
  expect(parseFloat(startingSlack.minWidth) || 0).toBe(0);
  expect(startingSlack.innerSlackPx).toBeLessThanOrEqual(2);
  expect(Math.abs(startingSlack.trailingPadDiffPx)).toBeLessThanOrEqual(2);
  expect(startingSlack.labelWeight).toBe("600");
  const widget = await tailEditor.locator("[data-live-invocation-widget]").elementHandle();
  const pending = await chip.elementHandle();
  const client = await page.context().newCDPSession(page);
  if (spaced) await page.keyboard.press("Space");
  const compose = (text: string) =>
    client.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
  await compose("ni");
  const proseStart = () => tailEditor.evaluate(editor => {
    const node = document.getSelection()!.anchorNode!;
    const range = document.createRange();
    range.setStart(node, node.textContent!.indexOf("ni"));
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    const block = editor.getBoundingClientRect();
    return [rect.left - block.left, rect.top - block.top];
  });
  const origin = await proseStart();
  expect(await pending!.evaluate(node => node.isConnected)).toBe(true);

  const pattern = "**/api/xmatrix/channels/channel-general/agent-launches/query";
  const started = {
    ...boundAntigravityLaunch("launch:typing", committedId, nowIso), sourceMention: body,
    routingDecision: { source: "jev", machine: { id: "m-idle", name: "build-idle" }, rows: [] },
  };
  await fixtureJson(page, "connecting", pattern, {
    launches: [{ ...started, firstReplyAt: undefined, activity: codex.activity }],
  });
  await push();
  await expect(chip).toContainText("Connecting");
  const statusLayout = await chip.evaluate((el) => {
    const labelRect = el.querySelector(".app-mention-chip-label")!.getBoundingClientRect();
    const status = el.querySelector(".app-mention-invocation-status")!;
    const iconRect = status.firstElementChild!.getBoundingClientRect();
    return {
      gapPx: Number((iconRect.left - labelRect.right).toFixed(2)),
    };
  });
  expect(statusLayout.gapPx).toBeGreaterThanOrEqual(3);
  expect(statusLayout.gapPx).toBeLessThanOrEqual(10);
  await expect(chip).toHaveAccessibleName(/machine:build-idle/);
  await compose("nihao");
  expect((await proseStart())[1]).toBe(origin[1]);
  expect(await widget!.evaluate(node => node.isConnected)).toBe(true);
  await fixtureJson(page, "started", pattern, { launches: [started] });
  await push();
  await expect(chip).toContainText("Started");
  expect((await proseStart())[1]).toBe(origin[1]);

  // Keep the refresh open so even a one-frame regression to Starting is observable.
  await fixtureRule(page, { id: "saving-prose", pattern, responder: { kind: "deferred", json: { launches: [started] } } });
  const settled = await chip.elementHandle();
  await client.send("Input.insertText", { text: "你好" });
  await page.keyboard.type("后续文字");
  await expect.poll(async () => (await fixtureRequests(page, "saving-prose")).length).toBeGreaterThan(0);
  await expect(chip).toContainText("Started");
  expect(await settled!.evaluate(node => node.isConnected)).toBe(true);
  await releaseFixture(page, "saving-prose");
  await expect.poll(async () => (await fixtureRequestBodies(page, "live-enter-patch")).at(-1))
    .toMatchObject({ body: `${body}${spaced ? " " : ""}你好后续文字` });
  await expect(tailEditor).toBeFocused();
  if (spaced) await expect(chip.getByText("model:gemini-4-neon")).toBeVisible();
  await expect(chip.getByText("machine:build-idle")).toBeHidden();
  await tailEditor.blur();
  await expect(page.getByText("machine:build-idle").first()).toBeVisible();
});

for (const trailingSpace of [false, true]) test(`local human cursor tracks inline summon chip width ${trailingSpace ? "with" : "without"} trailing space through Starting -> Connecting -> Started without input`, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const body = trailingSpace ? "@antigravity " : "@antigravity";
  const { push, committedId, nowIso, tailWrap, tailEditor } = await typeLiveSummon(page, body);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  const chip = tailEditor.locator(".app-mention-invocation");
  const bar = tailWrap.locator('[data-local-human-cursor-bar="true"]');
  await expect(chip).toContainText("Starting");
  await expect(tailEditor).toHaveAttribute("data-live-block-id", committedId);
  await expect(bar).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const measure = () => tailWrap.evaluate((wrap) => {
    const editorEl = wrap.querySelector<HTMLElement>("[data-live-block-editor]")!;
    const pEl = editorEl.querySelector("p")!;
    const chipEl = wrap.querySelector<HTMLElement>(".app-mention-invocation")!;
    const statusEl = wrap.querySelector<HTMLElement>(".app-mention-invocation-status")!;
    const barEl = wrap.querySelector<HTMLElement>('[data-local-human-cursor-bar="true"]')!;
    const flagEl = wrap.querySelector<HTMLElement>('[data-local-human-cursor-flag="true"]')!;
    const e = editorEl.getBoundingClientRect();
    const c = chipEl.getBoundingClientRect();
    const s = statusEl.getBoundingClientRect();
    const b = barEl.getBoundingClientRect();
    const f = flagEl.getBoundingClientRect();
    return {
      statusText: statusEl.textContent?.trim() ?? "",
      editorLeft: Number(e.left.toFixed(2)),
      chipLeft: Number(c.left.toFixed(2)),
      chipRight: Number(c.right.toFixed(2)),
      statusLeft: Number(s.left.toFixed(2)),
      statusRight: Number(s.right.toFixed(2)),
      barLeft: Number(b.left.toFixed(2)),
      flagLeft: Number(f.left.toFixed(2)),
      flagVisible: getComputedStyle(flagEl).visibility === "visible",
      pHeight: Number(pEl.getBoundingClientRect().height.toFixed(2)),
      pLineHeight: getComputedStyle(pEl).lineHeight,
    };
  });

  const waitForEdgeAt = async (stageText: string) => {
    await expect(chip).toContainText(stageText);
    await expect.poll(async () => {
      const m = await measure();
      return m.barLeft >= m.chipRight - 2 && m.barLeft <= m.chipRight + 14 && m.flagVisible && m.flagLeft > m.barLeft;
    }).toBe(true);
    return measure();
  };

  const atStarting = await waitForEdgeAt("Starting");
  const queryPattern = "**/api/xmatrix/channels/channel-general/agent-launches/query";
  const startedLaunch = {
    ...boundAntigravityLaunch("launch:cursor-track", committedId, nowIso),
    sourceMention: "@antigravity",
    routingDecision: { source: "jev", machine: { id: "m-idle", name: "build-idle" }, rows: [] },
  };
  const pushStage = async (ruleId: string, record: typeof startedLaunch, stageText: string) => {
    await fixtureJson(page, ruleId, queryPattern, { launches: [record] });
    await push();
    return waitForEdgeAt(stageText);
  };

  const atConnecting = await pushStage("connecting-cursor", { ...startedLaunch, firstReplyAt: undefined, activity: codex.activity }, "Connecting");
  expect(atConnecting.chipRight).toBeGreaterThan(atStarting.chipRight + 15);
  expect(atConnecting.barLeft).toBeGreaterThan(atStarting.barLeft + 15);

  const atStarted = await pushStage("started-cursor", startedLaunch, "Started");
  expect(atStarted.barLeft).toBeLessThan(atConnecting.barLeft - 10);

  // Continuing to type after the chip advances the cursor cleanly from the chip's right edge.
  await page.keyboard.type(trailingSpace ? "ok" : " ok");
  await expect.poll(async () => {
    const m = await measure();
    return m.barLeft > atStarted.barLeft + 6 && m.flagVisible && m.flagLeft > m.barLeft;
  }).toBe(true);

  // Moving to the start of the line places the caret before the chip, not after it.
  await page.keyboard.press("Home");
  await expect.poll(async () => {
    const m = await measure();
    return Math.abs(m.barLeft - m.chipLeft);
  }).toBeLessThanOrEqual(3);
});

test("typing @agent in LiveBlockEditor and pressing Enter shows unified live startup/connection status in place", async ({ page }) => {
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setUserAgentOverride", { userAgent: devices["Pixel 7"].userAgent });
  const softBackspace = () => client.send("Input.dispatchKeyEvent", {
    type: "rawKeyDown", key: "Process", windowsVirtualKeyCode: 229, commands: ["DeleteBackward"],
  });
  const { push, committedId, nowIso, tailWrap, tailEditor } = await typeLiveSummon(page, "修一下状态同步 @codex");

  // Escape with no completion open would discard the pending command
  // now that the opening prose already belongs to a saved paragraph.
  if (await page.locator(".app-mention-suggestions").isVisible()) await page.keyboard.press("Escape");
  await expect(tailEditor.locator(".app-command-editing")).toHaveCount(1);
  await expect(tailEditor.locator(".app-composer-chip-lead .app-mention-chip-avatar-face img")).toHaveAttribute("src", "/agent-vendors/openai.svg");
  await expect(tailEditor.locator('[data-testid="live-block-command-land-hint"]')).toHaveCount(0);
  const landHint = tailWrap.locator('[data-testid="live-block-command-land-hint"]');
  await expect(landHint).toContainText("Enter");
  await expect(landHint.getByRole("button")).toHaveCount(0);
  await expect(page.getByTestId("live-block-command-confirm")).toHaveCount(0);
  await expect(page.getByTestId("live-block-command-cancel")).toHaveCount(0);
  const [editorBox, hintBox] = await Promise.all([tailEditor.boundingBox(), landHint.boundingBox()]);
  expect(editorBox).not.toBeNull();
  expect(hintBox).not.toBeNull();
  expect(hintBox!.y).toBeGreaterThanOrEqual(editorBox!.y + editorBox!.height - 1);
  await expect(tailEditor.locator(".app-mention-invocation")).toHaveCount(0);

  // Press Enter: command lands in place, editor stays open, and Starting appears immediately with its leading avatar.
  await page.keyboard.press("Enter");
  await expect(tailEditor.locator(".app-command-editing")).toHaveCount(0);
  await expect(tailEditor.locator(".app-mention-summon-written")).toContainText("Starting");
  await expect(tailEditor.locator(".app-mention-summon-written .app-mention-chip-avatar-face img")).toHaveAttribute("src", "/agent-vendors/openai.svg");
  await expect(tailEditor).toHaveAttribute("data-live-block-id", committedId);

  // Hub transitions launch to Connecting -> live chip updates in place inside LiveBlockEditor.
  const connectingLaunch = {
    launchId: "launch:live:codex",
    channelId: E2E_CHANNEL.id,
    sourceMessageId: committedId,
    sourceMention: "@codex",
    targetName: "codex",
    runId: "run:live:codex",
    instanceId: "instance:live:codex",
    launchKind: "registration",
    state: "connected",
    attempt: 0,
    retryable: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    preparedAt: nowIso,
    commandDurableAt: nowIso,
    admittedAt: nowIso,
    spawnedAt: nowIso,
    activity: {
      runStatus: "running",
      phase: "relay_register_retrying",
      updatedAt: nowIso,
      hostName: "Workstation",
      connectionRetry: { attempt: 2 },
    },
  };
  await fixtureJson(page, "live-enter-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [connectingLaunch],
    rejections: [],
    continuations: [],
  });
  await push();

  const liveChip = tailEditor.locator(".app-mention-invocation");
  await expect(liveChip).toContainText("@codex");
  await expect(liveChip).toContainText("Connecting");
  await expect(liveChip.locator(".app-mention-chip-avatar-face img")).toHaveAttribute("src", "/agent-vendors/openai.svg");

  // Clicking the chip opens the right-rail invocation inspector without dismissing LiveBlockEditor.
  await openChip(liveChip);
  const panel = inspectorPanel(page);
  await expect(panel).toContainText("@codex");
  await expect(panel).toContainText("Workstation");
  await expect(tailEditor).toBeVisible();
  await panel.getByRole("button", { name: "Back to details" }).click();
  await expect(panel).toHaveCount(0);

  // Hub transitions launch to Started -> same chip updates in place.
  await fixtureJson(page, "live-enter-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [{
      ...connectingLaunch,
      connectedAt: nowIso,
      firstReplyAt: nowIso,
      activity: {
        runStatus: "running",
        phase: "turn_running",
        updatedAt: nowIso,
        hostName: "Workstation",
      },
    }],
    rejections: [],
    continuations: [],
  });
  await push();
  await expect(liveChip).toContainText("Started");

  // From the end of the line (span.to), ArrowLeft steps 1 char inside @codex to edit raw text;
  // ArrowRight steps back out to span.to and restores the chip.
  await tailEditor.focus();
  await page.keyboard.press("End");
  await expect(liveChip).toContainText("Started");
  await page.keyboard.press("ArrowLeft");
  await expect(tailEditor.locator(".app-mention-invocation")).toHaveCount(0);
  await expect(tailEditor.locator(".app-composer-chip-lead .app-mention-chip-avatar-face img")).toHaveAttribute("src", "/agent-vendors/openai.svg");
  await page.keyboard.press("ArrowRight");
  await expect(liveChip).toContainText("Started");
  await expect(liveChip.locator(".app-mention-chip-avatar-face img")).toHaveAttribute("src", "/agent-vendors/openai.svg");

  // Backspace at the right edge of the landed chip arms atomic deletion confirmation instead of corrupting text.
  await page.keyboard.press("End");
  await page.keyboard.press("Backspace");
  await expect(tailEditor.locator('[data-testid="live-block-chip-delete-confirm"]')).toBeVisible();
  await expect(liveChip).toHaveAttribute("data-armed-delete", "true");
  // Escape disarms with zero mutation.
  await page.keyboard.press("Escape");
  await expect(tailEditor.locator('[data-testid="live-block-chip-delete-confirm"]')).toHaveCount(0);
  await expect(liveChip).toContainText("@codex");

  // The Android soft keyboard must get the same confirmation as the hardware key.
  await softBackspace();
  await expect(tailEditor.locator('[data-testid="live-block-chip-delete-confirm"]')).toBeVisible();
  await softBackspace();
  await expect(tailEditor.locator(".app-mention-invocation")).toHaveCount(0);
  await expect.poll(async () => (await fixtureRequestBodies(page, "live-enter-patch")).length).toBeGreaterThanOrEqual(1);
});

test("inline hover edit and delete confirmation work on landed declarative commands in Read mode", async ({ page }) => {
  const editedAt = "2026-09-13T00:00:11.000Z";
  const msgId = "message-inline-hover-remove";
  const boundLaunch = boundAntigravityLaunch("launch:inline:1", msgId, editedAt);
  await installWorkspaceStubs(page, {
    spaces: [E2E_SPACE],
    channels: [{ ...E2E_CHANNEL, messageCount: 1, lastMessageSequence: 1, historyHeadSequence: 1, updatedAt: editedAt }],
  });
  await fixtureJson(page, "inline-hover-history", "**/api/xmatrix/channels/channel-general/history**", {
    messages: [
      {
        messageId: msgId,
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "请帮我排查这个问题 @antigravity:1 machine:build-box",
        sentAt: E2E_NOW,
        editedAt,
        entityVersion: 2,
        from: E2E_USER_SENDER,
      },
    ],
    hasMore: false,
  });
  await fixtureJson(page, "inline-hover-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
    launches: [boundLaunch],
    rejections: [],
    continuations: [],
  });
  await fixtureJson(page, "inline-hover-patch", `**/api/xmatrix/channels/channel-general/messages/${msgId}`, {
    message: {
      messageId: msgId,
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      body: "请帮我排查这个问题",
      sentAt: E2E_NOW,
      editedAt,
      entityVersion: 3,
      from: E2E_USER_SENDER,
    },
  }, { method: "PATCH", status: 200 });

  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const msg = page.locator(`[id="message:${msgId}"]`);
  const chip = msg.locator(".app-mention-invocation");
  await expect(chip).toBeVisible();

  // Hovering reveals inline Edit and Delete buttons without popping any floating overlay.
  await chip.hover();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const deleteBtn = msg.getByTestId("live-block-chip-delete");
  await expect(deleteBtn).toBeVisible();

  // Clicking X arms inline confirmation stating it will remove & stop @antigravity:1.
  await deleteBtn.click();
  const confirmBar = msg.getByTestId("live-block-chip-delete-confirm");
  await expect(confirmBar).toBeVisible();
  await expect(confirmBar).toContainText("@antigravity:1");

  // Cancelling leaves the declaration untouched.
  await msg.getByTestId("live-block-chip-delete-cancel-btn").click();
  await expect(confirmBar).toHaveCount(0);
  expect((await fixtureRequestBodies(page, "inline-hover-patch")).length).toBe(0);

  // Arming again and confirming sends a clean PATCH with the declaration stripped.
  await chip.hover();
  await deleteBtn.click();
  await msg.getByTestId("live-block-chip-delete-confirm-btn").click();
  await expect.poll(async () => (await fixtureRequestBodies(page, "inline-hover-patch")).length).toBe(1);
  const [patchBody] = await fixtureRequestBodies(page, "inline-hover-patch") as Array<{ body: string }>;
  expect(patchBody.body).toBe("请帮我排查这个问题");
});

test.describe("mobile touch command confirmation separation", () => {
  test.use({ viewport: { width: 390, height: 852 }, isMobile: true, hasTouch: true });

  async function openMobileFlow(page: Page) {
    const nowIso = "2026-09-13T00:00:10.000Z";
    const committedId = "message-mobile-touch-confirm";
    const committedMessage = {
      messageId: committedId,
      channelId: E2E_CHANNEL.id,
      sequence: 3,
      body: "修一下同步问题 @codex",
      sentAt: nowIso,
      entityVersion: 1,
      from: E2E_USER_SENDER,
    };

    await installWorkspaceStubs(page, {
      spaces: [E2E_SPACE],
      channels: [{ ...E2E_CHANNEL, messageCount: 2, lastMessageSequence: 2, historyHeadSequence: 2 }],
      agents: [{
        agentId: "agent-codex",
        name: "codex",
        kind: "agent",
        vendor: "openai",
        online: true,
        status: "online",
        instances: [{
          instanceId: "inst-codex-1",
          name: "codex:1",
          online: true,
          status: "online",
          machineName: "Workstation",
        }],
      }],
    });
    await fixtureJson(page, "mobile-confirm-history", "**/api/xmatrix/channels/channel-general/history**", {
      messages: [{
        messageId: "message-mobile-seed",
        channelId: E2E_CHANNEL.id,
        sequence: 1,
        body: "之前有一条记录。",
        sentAt: E2E_NOW,
        entityVersion: 1,
        from: E2E_USER_SENDER,
      }, {
        ...committedMessage, messageId: "message-next", sequence: 2, body: "下一条消息。",
      }],
      hasMore: false,
    });
    await fixtureJson(page, "mobile-confirm-post", "**/api/xmatrix/channels/channel-general/messages", {
      message: { ...committedMessage, body: "修" },
    }, { method: "POST", status: 201 });
    await fixtureRule(page, { id: "mobile-confirm-patch", method: "PATCH",
      pattern: `**/api/xmatrix/channels/channel-general/messages/${committedId}`,
      responder: { kind: "messageEdit", message: { ...committedMessage, entityVersion: 2 } } });
    await fixtureJson(page, "mobile-confirm-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query", {
      launches: [],
      rejections: [],
      continuations: [],
    });

    await fixtureJson(page, "mobile-confirm-existing", "**/api/xmatrix/channels/channel-general/messages/message-mobile-seed", {
      message: { ...committedMessage, messageId: "message-mobile-seed", sequence: 1, entityVersion: 2, body: "之前有一条记录。 @codex 你好" },
    }, { method: "PATCH", status: 200 });
    await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  }

  async function openPendingCommand(page: Page, { waitForAutosave = false } = {}) {
    await openMobileFlow(page);
    const tailWrap = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor-wrap]');
    const tailEditor = tailWrap.locator("[data-live-block-editor]");
    await expect(tailEditor).toBeVisible();
    await tailEditor.tap();
    const footerSize = () => tailWrap.evaluate((wrap) => {
      const editor = wrap.querySelector("[data-live-block-editor]")!;
      return wrap.getBoundingClientRect().bottom - editor.getBoundingClientRect().bottom;
    });
    await page.keyboard.type("修一下同步问题 ");
    if (waitForAutosave) {
      await expect(tailEditor).toHaveAttribute("data-live-block-editor", "edit");
      expect(await fixtureRequestBodies(page, "mobile-confirm-post")).toEqual([
        expect.objectContaining({ body: "修" }),
      ]);
      await expect.poll(async () => (await fixtureRequestBodies(page, "mobile-confirm-patch")).at(-1)?.body)
        .toBe("修一下同步问题");
    }
    const before = await footerSize();
    // Escape cancels a pending command once the draft has bound to its saved
    // block. Leave it pending for Return and the command bar to exercise.
    await page.keyboard.type("@codex");

    await expect(page.getByTestId("live-block-command-confirm")).toBeVisible();
    // The attachment row must not grow and displace the caret when Confirm appears.
    expect(await footerSize()).toBeCloseTo(before, 0);
    return { tailWrap, tailEditor };
  }

  test("a touch Return without beforeinput finishes before the next character", async ({ page }) => {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setUserAgentOverride", { userAgent: devices["Pixel 7"].userAgent });
    const { tailEditor } = await openPendingCommand(page, { waitForAutosave: true });
    // A key pair without beforeinput still inserts one break before the
    // next text, even next to a decorated command (observed on WebKit).
    for (const type of ["rawKeyDown", "keyUp"] as const) {
      await client.send("Input.dispatchKeyEvent", {
        type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13,
      });
    }
    await page.keyboard.insertText("正文");
    await expect(tailEditor.locator("p")).toHaveCount(2);
    await expect(tailEditor.locator("p").last()).toHaveText("正文");
    await expect(tailEditor.locator(".app-command-editing")).toHaveCount(1);
  });

  test("soft keyboard confirmation and paragraph edits leave a pending @command editable", async ({ page }) => {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setUserAgentOverride", { userAgent: devices["Pixel 7"].userAgent });
    const { tailEditor } = await openPendingCommand(page);
    // Keep the composition settle timer pending through the next real break.
    await page.clock.install({ time: new Date() });
    await page.clock.pauseAt(new Date(Date.now() + 1200));
    // A bare IME confirmation has no paragraph intent.
    await client.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 229,
    });
    await expect(tailEditor.locator("p")).toHaveCount(1);
    await expect(tailEditor.locator(".app-command-editing")).toHaveCount(1);
    await client.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown", key: "Process", windowsVirtualKeyCode: 229, commands: ["InsertParagraph"],
    });
    await expect(tailEditor.locator("p")).toHaveCount(2);
    await client.send("Input.imeSetComposition", { text: "ni", selectionStart: 2, selectionEnd: 2 });
    await client.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 229, commands: ["InsertParagraph"],
    });
    await client.send("Input.insertText", { text: "你" });
    await page.keyboard.insertText("好");
    await expect(tailEditor.locator("p")).toHaveCount(2);
    await expect(tailEditor.locator("p").last()).toHaveText("你好");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("继续");
    await page.clock.runFor(300);
    await expect(tailEditor.locator("p")).toHaveCount(3);
    await expect(tailEditor.locator("p").last()).toHaveText("继续");
    await expect(tailEditor).toBeFocused();
    await expect(page.getByTestId("live-block-command-confirm")).toBeVisible();
    await expect(tailEditor.locator(".app-command-editing")).toHaveCount(1);
    const writes = [
      ...(await fixtureRequestBodies(page, "mobile-confirm-post")),
      ...(await fixtureRequestBodies(page, "mobile-confirm-patch")),
    ] as Array<{ body?: string }>;
    expect(writes.some((entry) => entry.body?.includes("@codex"))).toBe(false);
  });

  test("editing an existing message leaves rows in place and a tap during composition never queues a command", async ({ page }) => {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setUserAgentOverride", { userAgent: devices["Pixel 7"].userAgent });
    await openMobileFlow(page);
    const message = page.locator('[id="message:message-mobile-seed"]');
    const editor = message.locator('[data-live-block-editor="edit"]');
    const next = page.locator('[id="message:message-next"]');
    await message.getByText("之前有一条记录。").first().tap();
    await expect(editor).toBeFocused();
    await page.keyboard.press("End");
    const before = await next.boundingBox();
    await page.keyboard.insertText(" @codex ");
    const confirm = page.getByTestId("live-block-command-confirm");
    await expect(confirm).toBeVisible();
    expect((await next.boundingBox())!.y).toBeCloseTo(before!.y, 0);
    await client.send("Input.imeSetComposition", { text: "nihao", selectionStart: 5, selectionEnd: 5 });
    await expect(confirm).toBeDisabled();
    await expect(page.getByTestId("live-block-command-cancel")).toBeDisabled();
    const box = (await confirm.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(editor).toBeFocused();
    await client.send("Input.insertText", { text: "你好" });
    await expect(editor).toContainText("你好");
    const commands = async () => {
      const writes = await fixtureRequestBodies(page, "mobile-confirm-existing") as Array<{ body?: string }>;
      return writes.filter((write) => write.body?.includes("@codex"));
    };
    // Allow the normal prose autosave to finish before checking deferred effects.
    await expect.poll(async () => (await fixtureRequestBodies(page, "mobile-confirm-existing")).length).toBeGreaterThan(0);
    expect(await commands()).toEqual([]);
    await expect(editor).toBeFocused();
    await confirm.tap();
    await expect.poll(commands).toEqual([expect.objectContaining({ body: "之前有一条记录。 @codex 你好" })]);
    await expect(confirm).toHaveCount(0);
  });

  test("a narrow touch keyboard leaves large actions reachable and cancel keeps the prose", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 690 });
    const { tailEditor } = await openPendingCommand(page);
    // On iOS the visual viewport can shrink and pan without a layout resize.
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      Object.defineProperties(viewport, { height: { value: 360 }, offsetTop: { value: 32 } });
      viewport.dispatchEvent(new Event("resize"));
    });
    const bar = page.getByTestId("live-block-command-bar");
    const bounds = (await bar.boundingBox())!;
    expect(bounds.y + bounds.height).toBeCloseTo(392, 0);
    expect(bounds.width).toBeCloseTo(320, 0);
    const cancel = bar.getByTestId("live-block-command-cancel");
    expect((await cancel.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    // WebKit synthesizes no click if an enabled button cancels pointerdown.
    const press = page.evaluate(() => new Promise<boolean>((resolve) => {
      document.addEventListener("pointerdown", (event) => resolve(event.defaultPrevented), { once: true });
    }));
    await cancel.tap();
    expect(await press).toBe(false);
    await expect(bar).toHaveCount(0);
    await expect(tailEditor).toBeFocused();
    await expect(tailEditor).toContainText("修一下同步问题");
    await expect(tailEditor).not.toContainText("@codex");
  });

  test("touch editing separates the full-width bar from the document and dismisses focus on explicit tap", async ({ page }) => {
    const { tailWrap, tailEditor } = await openPendingCommand(page);
    // Local human cursor pill ("正在写") stays hidden on coarse touch devices so it never crowds the caret.
    await expect(tailWrap.locator('[data-local-human-cursor-flag="true"]')).toBeHidden();

    await expect(page.getByTestId("live-block-command-land-hint")).toHaveCount(0);
    await expect(tailWrap.getByRole("button", { name: "Confirm", exact: true })).toHaveCount(0);
    const landHint = page.getByTestId("live-block-command-bar");
    const confirmBtn = landHint.getByTestId("live-block-command-confirm");
    const cancelBtn = landHint.getByTestId("live-block-command-cancel");
    await expect(landHint).toBeVisible();
    await expect(confirmBtn).toBeVisible();
    await expect(cancelBtn).toBeVisible();

    const [editorBox, hintBox, confirmBox] = await Promise.all([
      tailEditor.boundingBox(),
      landHint.boundingBox(),
      confirmBtn.boundingBox(),
    ]);
    expect(editorBox).not.toBeNull();
    expect(hintBox).not.toBeNull();
    expect(confirmBox).not.toBeNull();
    expect(hintBox!.y).toBeGreaterThanOrEqual(editorBox!.y + editorBox!.height + 4);
    expect(hintBox!.y + hintBox!.height).toBeCloseTo(852, 0);
    expect(confirmBox!.height).toBeGreaterThanOrEqual(48);
    expect(confirmBox!.width).toBeGreaterThan(hintBox!.width / 2);

    // Tapping near the end of the text line to reposition the caret never confirms or lands `@codex`.
    await page.touchscreen.tap(editorBox!.x + editorBox!.width - 10, editorBox!.y + editorBox!.height / 2);
    await page.waitForTimeout(400);
    const beforeCommits = [
      ...(await fixtureRequestBodies(page, "mobile-confirm-post")),
      ...(await fixtureRequestBodies(page, "mobile-confirm-patch")),
    ] as Array<{ body?: string }>;
    expect(beforeCommits.some((entry) => String(entry.body ?? "").includes("@codex"))).toBe(false);
    await expect(landHint).toBeVisible();

    // Explicitly tapping the bottom bar Confirm button lands `@codex` and dismisses editor focus.
    await confirmBtn.tap();
    await expect.poll(async () => {
      const allCommits = [
        ...(await fixtureRequestBodies(page, "mobile-confirm-post")),
        ...(await fixtureRequestBodies(page, "mobile-confirm-patch")),
      ] as Array<{ body?: string }>;
      return allCommits.some((entry) => entry.body === "修一下同步问题 @codex");
    }).toBe(true);
    await expect(landHint).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.closest("[data-live-block-editor]") !== null)).toBe(false);
  });
});

test("the original declaration follows a handoff and then a reborn on invocation pushes", async ({ page }) => {
  const body = "@codex machine:workstation model:original";
  const original = { ...codex, instanceId: `${E2E_CHANNEL.id}:1`, sourceMention: body, firstReplyAt: E2E_NOW };
  const push = await installInvocationFixture(page, [original], body);
  await page.goto("/app/personal-sspaceperso/channels/general-cchannelgen", { waitUntil: "domcontentloaded" });
  const chip = page.locator(".app-mention-invocation");
  const label = chip.locator(".app-mention-chip-label");
  await expect(label).toHaveText(body);
  const successor = { ...launch("antigravity", "registration"), instanceId: `${E2E_CHANNEL.id}:2`,
    handoffSourceInstanceId: original.instanceId, firstReplyAt: E2E_NOW, targetHarness: "antigravity",
    routingDecision: { source: "deterministic", rows: [], machine: { id: "machine-2", name: "Laptop" } } };
  const replace = async (continuations: unknown[]) => {
    await fixtureJson(page, "invocation-launches", "**/api/xmatrix/channels/channel-general/agent-launches/query",
      { launches: [original, successor], continuations });
    await push();
  };
  await replace([]);
  await expect(label).toHaveText("@antigravity:2 machine:Laptop");
  await replace([{ ...reborn, sourceMention: "@antigravity:2", sourceName: "antigravity", sourceOrdinal: 2,
    sourceInstanceId: successor.instanceId, sourceRunId: successor.runId, targetInstanceId: successor.instanceId,
    targetName: "antigravity", targetModel: "resumed", createdAt: new Date(Date.parse(E2E_NOW) + 1000).toISOString() }]);
  await expect(label).toHaveText("@antigravity:2 machine:Laptop model:resumed");
  await expect(chip).toContainText("Spawning");
  await openChip(chip);
  await expect(inspectorPanel(page)).toContainText("Reborn requested");
});
