import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_SPACE, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule, openWorkspaceWithStubs, releaseFixture } from "./workspace-fixtures";
import { expectDraft, setDraftSelection } from "./composer-draft";

test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });
test.beforeEach(async ({ page }) => {
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL],
    registrations: [{ key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "mac-id", harness: "codex" },
      displayName: "codex", machineName: "My Mac", models: ["test-model"],
      modelCatalog: [{ model: "test-model", efforts: [{ value: "high" }] }] }],
    launchTargets: { repos: [{ value: "owner/xmatrix" }], workspaces: [
      { canonicalCwd: "/work/xmatrix", ownerUserId: "e2e-user", machineId: "mac-id", hostName: "My Mac" }
    ] },
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
});

async function selectRepository(page: import("@playwright/test").Page) {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  await input.fill("@auto repo:xmat");
  await expect(page.locator(".app-mention-suggestions")).toContainText("owner/xmatrix");
  await input.press("Tab");
  return input;
}

test("the Space preloads repositories before typing and a GitHub change refreshes its shared answer", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  await expectDraft(input, "");
  await expect.poll(async () => (await fixtureRequests(page, "launch-targets")).length).toBe(1);
  for (let pick = 0; pick < 3; pick++) {
    await input.fill("@auto repo:");
    await expect(page.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
    await input.fill("");
  }
  expect((await fixtureRequests(page, "launch-targets")).length).toBe(1);
  await fixtureJson(page, "github-catalog-change", "**/api/xmatrix/spaces/*/launch-targets**", {
    spaceId: E2E_SPACE.id, repoStatus: "authorized", repos: [{ value: "owner/renamed" }], workspaces: [],
  });
  await page.evaluate(spaceId => window.dispatchEvent(new CustomEvent("xmatrix:workspace-resource-changed", {
    detail: { spaceId, resource: "launch_targets" },
  })), E2E_SPACE.id);
  await input.fill("@auto repo:");
  await expect(page.getByRole("option").filter({ hasText: "repo:owner/renamed" })).toBeVisible();
  expect((await fixtureRequests(page, "github-catalog-change")).length).toBe(1);
});

test("a bare @ offers runtimes only, a typed one also the conditions that may open a summon", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const overlay = page.locator(".app-mention-suggestions");
  await input.fill("@");
  await expect(overlay.getByRole("option").filter({ hasText: "codex" }).first()).toBeVisible();
  await expect(overlay.getByText("Agent", { exact: true })).toBeVisible();
  await expect(overlay.getByText("Condition", { exact: true })).toHaveCount(0);
  for (const condition of ["repo:owner/xmatrix", "model:test-model", "machine:"]) {
    await expect(overlay.getByRole("option").filter({ hasText: condition })).toHaveCount(0);
  }
  // `@Mac` names the machine: the summon fixes it and Jev chooses the rest.
  await input.fill("@Mac");
  await overlay.getByRole("option").filter({ hasText: "@machine:My Mac" }).click();
  await expectDraft(input, '@machine:"My Mac" ');
  await expect(input.locator(".app-mention-chip[data-mention]").first()).toHaveText('@machine:"My Mac"');
  await expect(overlay.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await input.fill("@xmat");
  await expect(overlay.getByRole("option").filter({ hasText: "@repo:owner/xmatrix" })).toBeVisible();
  await input.fill("@codex ");
  await expect(overlay.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await expect(overlay.getByRole("option").filter({ hasText: "model:test-model" })).toBeVisible();
});

test("a set condition leaves no options of its field in the completion", async ({ page }) => {
  await fixtureJson(page, "two-repos", "**/api/xmatrix/spaces/*/launch-targets**", {
    spaceId: E2E_SPACE.id, repoStatus: "authorized",
    repos: [{ value: "owner/one" }, { value: "owner/two" }], workspaces: [],
  });
  await page.reload();
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const overlay = page.locator(".app-mention-suggestions");
  await input.fill("@auto repo:own");
  await overlay.getByRole("option").filter({ hasText: "repo:owner/one" }).click();
  await expectDraft(input, "@auto repo:owner/one ");
  // The chosen repo is set, so no repo option remains; the other condition
  // fields are still offered.
  await expect(overlay.getByRole("option").filter({ hasText: "repo:" })).toHaveCount(0);
  await expect(overlay.getByRole("option").filter({ hasText: "model:test-model" })).toBeVisible();
});

test("completion stays in the message and highlights without a condition header", async ({ page }) => {
  const input = await selectRepository(page);
  await expectDraft(input, "@auto repo:owner/xmatrix ");
  await expect(page.getByLabel("Task launch conditions")).toHaveCount(0);
  await expect(input.locator(".app-mention-chip[data-mention]").first()).toHaveText("@auto repo:owner/xmatrix");
  await input.pressSequentially("model:tes");
  await input.press("Tab");
  await expectDraft(input, "@auto repo:owner/xmatrix model:test-model ");
  await input.press("Escape");
  await input.pressSequentially("ordinary words");
  await expectDraft(input, "@auto repo:owner/xmatrix model:test-model ordinary words");
});

test("a summon in the draft is drawn as its chip and wraps with the text, which stays as written", async ({ page }, testInfo) => {
  // A narrower window keeps the first summon wider than the composer, so it wraps.
  await page.setViewportSize({ width: 860, height: 900 });
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const body = "@auto repo:owner/xmatrix model:test-model effort:high\n@codex repo:owner/xmatrix";
  await input.fill(body);
  await input.press("Escape");
  await expectDraft(input, "@auto repo:owner/xmatrix model:test-model effort:high\n\n@codex repo:owner/xmatrix");
  const chips = input.locator(".app-mention-chip[data-mention]");
  await expect(chips.filter({ hasText: "@auto repo:owner/xmatrix model:test-model effort:high" })).toHaveCount(1);
  // Draft mentions render a leading avatar seamlessly joined to each viewing-state highlight.
  await expect(input.locator(".app-composer-chip-lead .app-mention-chip-avatar-face")).toHaveCount(2);
  await expect(chips.filter({ hasText: "@codex repo:owner/xmatrix" })).toHaveCount(1);
  // Each wrapped line of the summon carries its own piece of the pill.
  const lines = await chips.first().evaluate(node => new Set([...node.getClientRects()].map(rect => Math.round(rect.top))).size);
  expect(lines).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: testInfo.outputPath("inline-composer.png") });
});

test("harness-first completion uses new syntax and preserves words before and after it", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  await input.fill("Before @codex after");
  await setDraftSelection(input, 13);
  await input.press("ArrowLeft");
  await input.press("ArrowRight");
  await page.getByRole("option").filter({ hasText: /^codex$/u }).click();
  await expectDraft(input, "Before @codex after");
});

test("completing a later summon preserves the first summon, spacing, quotes and suffix", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const prefix = '@auto effort:high repo:"owner/xmatrix" first\nthen @auto  ';
  await input.fill(prefix + "repo:own-old after  ");
  await setDraftSelection(input, "-old");
  await input.press("ArrowLeft");
  await input.press("ArrowRight");
  await expect(page.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await input.press("Tab");
  await expectDraft(input, '@auto effort:high repo:"owner/xmatrix" first\n\nthen @auto  repo:owner/xmatrix after  ');
});

test("selecting Auto beside a summon adds another summon", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  await input.fill("@auto @auto");
  await input.press("Tab");
  await expectDraft(input, "@auto @auto ");
});

for (const [name, body, expected] of [
  ["ordinary prose", "Any words\nremain exactly as written", "Any words\n\nremain exactly as written"],
  ["summon without task", "@auto repo:owner/xmatrix", "@auto repo:owner/xmatrix"],
  ["multiple summons", '@auto effort:high repo:"owner/xmatrix"  first\n@auto second', '@auto effort:high repo:"owner/xmatrix"  first\n\n@auto second'],
  ["retired syntax", "@codex:new: Check tests", "@codex:new: Check tests"],
]) {
  test(`sending ${name} preserves the original message`, async ({ page }) => {
    await fixtureJson(page, "source", "**/api/xmatrix/channels/channel-general/messages",
      { message: { id: "source-id" } }, { method: "POST" });
    const input = page.locator('[data-live-block-editor="insert"]').first();
    // Explicit send must preserve a whole command and never duplicate an immediate prose write.
    await expectDraft(input, "");
    await page.clock.install();
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
    await input.fill(body);
    await input.press("Escape");
    await input.press("ControlOrMeta+Enter");
    await page.clock.resume();
    await expect.poll(async () => (await fixtureRequestBodies(page, "source")).length).toBe(1);
    expect((await fixtureRequestBodies(page, "source"))[0].body).toBe(expected);
  });
}

test("sending malformed duplicate-condition syntax fails closed without silently dropping the draft", async ({ page }) => {
  await fixtureJson(page, "source", "**/api/xmatrix/channels/channel-general/messages",
    { message: { id: "source-id" } }, { method: "POST" });
  const input = page.locator('[data-live-block-editor="insert"]').first();
  await input.fill("@auto effort:high effort:low");
  await input.press("Escape");
  await input.press("ControlOrMeta+Enter");
  await expect(page.getByText(/Finish the command before it lands/u)).toBeVisible();
  expect((await fixtureRequestBodies(page, "source")).length).toBe(0);
  await expectDraft(input, "@auto effort:high effort:low");
});

test("retired launch input has no workspace picker", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  for (const body of ["@codex:new:", "@codex:once:", "@auto mode:once"]) {
    await input.fill(body);
    await expect(page.locator(".app-mention-suggestions")).not.toBeVisible();
    await expectDraft(input, body);
  }
});

test.describe("mobile launch syntax", () => {
  test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  test("touch completion remains editable inline", async ({ page }) => {
    await page.getByTestId("document-tail-trigger").tap();
    const input = page.locator('[data-live-block-editor="insert"]').first();
    await input.fill("@codex");
    await page.getByRole("option").filter({ hasText: /^codex$/u }).tap();
    await expectDraft(input, "@codex ");
    await input.pressSequentially("effort:h");
    await page.getByRole("option").filter({ hasText: "effort:high" }).tap();
    await expectDraft(input, "@codex effort:high ");
    await expect(page.getByLabel("Task launch conditions")).toHaveCount(0);
  });
});


for (const [fragment, suggestion, result] of [
  ["repo:registered", "repo:owner/registered-repo", "repo:owner/registered-repo"],
  ["machine:registered", "machine:Registered Mac", 'machine:"Registered Mac"'],
  ["harness:cod", "@codex", "@codex"],
  ["model:registered", "model:registered-model", "model:registered-model"],
  ["effort:hi", "effort:high", "effort:high"],
  ["pwd:/work", "pwd:/work/registered", 'pwd:/work/registered machine:"Registered Mac"'],
]) {
  test(`new syntax completes ${fragment} from registrations without legacy Profiles or live instances`, async ({ page }) => {
    // Override only this catalog. Reinstalling the entire workspace on a live
    // page temporarily lets the broad Space rule answer a pending page-tree read.
    await fixtureRule(page, { id: "launch-targets", pattern: "**/api/xmatrix/spaces/*/launch-targets**",
      responder: { kind: "launchTargets", repos: [{ value: "owner/registered-repo" }], workspaces: [
        { canonicalCwd: "/work/registered", ownerUserId: "e2e-user", machineId: "registered-machine", hostName: "registered-host" }] } });
    const registration = {
      key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "registered-machine", harness: "codex" },
      displayName: "Codex", ownerName: "Owner", machineName: "Registered Mac", version: 1,
      state: "enabled", routingReady: true, models: ["registered-model"],
      modelCatalog: [{ model: "registered-model", description: "", efforts: [{ value: "high", description: "" }] }],
      canManageOwnerGrant: false, canConfigureSpace: false, canRemoveFromSpace: false,
    };
    await fixtureJson(page, "registration-catalog", "**/api/xmatrix/spaces/*/agent-registrations", {
      registrations: [registration], capabilities: [{ harness: "codex", models: registration.models, locations: [registration] }],
    });
    await page.reload();
    const input = page.locator('[data-live-block-editor="insert"]').first();
    // Start directly at a field; no preceding @ completion should be needed to load the catalogs.
    await input.fill("Before @auto " + fragment);
    await page.getByRole("option").filter({ hasText: suggestion }).click();
    await expectDraft(input, "Before " + (result.startsWith("@") ? result : "@auto " + result) + " ");
    await expect(page.getByLabel("Task launch conditions")).toHaveCount(0);
  });
}

test("with no declared models, model: completes from the runtime's own catalog where its daemon applies one", async ({ page }) => {
  const registration = {
    key: { spaceId: E2E_SPACE.id, ownerUserId: "e2e-user", machineId: "native-machine", harness: "claude" },
    displayName: "Claude", ownerName: "Owner", machineName: "Native Mac", version: 1,
    state: "enabled", routingReady: true, models: [], nativeModels: true, parameterModel: "claude-opus-5-5",
    modelCatalog: [
      { model: "claude-opus-5-5", description: "", names: ["default"], isDefault: true, efforts: [{ value: "max", description: "" }] },
      { model: "claude-sonnet-5-5", description: "", names: ["sonnet", "Sonnet"], efforts: [{ value: "low", description: "" }] }],
    canManageOwnerGrant: false, canConfigureSpace: false, canRemoveFromSpace: false,
  };
  await fixtureJson(page, "registration-catalog", "**/api/xmatrix/spaces/*/agent-registrations", {
    registrations: [registration], capabilities: [{ harness: "claude", models: [], locations: [registration] }],
  });
  await page.reload();
  const input = page.locator('[data-live-block-editor="insert"]').first();
  await input.fill("@claude model:claude-son");
  await page.getByRole("option").filter({ hasText: "model:claude-sonnet-5-5" }).click();
  await expectDraft(input, "@claude model:claude-sonnet-5-5 ");
  // A model written by the runtime's short name still offers that model's efforts.
  await input.fill("@claude model:sonnet effort:");
  await expect(page.getByRole("option").filter({ hasText: "effort:low" })).toBeVisible();
  await expect(page.getByRole("option").filter({ hasText: "effort:max" })).toHaveCount(0);
});

test("typing a summon and a space opens tag choices without changing shortcut submission", async ({ page }) => {
  await fixtureJson(page, "source", "**/api/xmatrix/channels/channel-general/messages",
    { message: { id: "source-id" } }, { method: "POST" });
  const input = page.locator('[data-live-block-editor="insert"]').first();
  await input.fill("@auto ");
  await expect(page.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await input.press("ControlOrMeta+Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "source")).length).toBe(1);
  expect((await fixtureRequestBodies(page, "source"))[0].body.trim()).toBe("@auto");
});


test("machine values stay visible while typing the colon and value", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const machine = page.getByRole("option").filter({ hasText: "machine:My Mac" });
  await input.fill("@codex machine");
  await expect(machine).toBeVisible();
  await input.pressSequentially(":");
  await expect(machine).toBeVisible();
  await expect(page.getByRole("option").filter({ hasText: "pwd:" })).toHaveCount(0);
  await input.pressSequentially("My");
  await expect(machine).toBeVisible();
  await input.press("Tab");
  await expectDraft(input, '@codex machine:"My Mac" ');
  await input.pressSequentially("model:tes");
  await input.press("Tab");
  await expectDraft(input, '@codex machine:"My Mac" model:test-model ');
});

async function pickCodexSummon(page: import("@playwright/test").Page) {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const overlay = page.locator(".app-mention-suggestions");
  await input.click();
  await input.pressSequentially("@cod");
  await expect(overlay.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, "@codex ");
  await expect(overlay.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  return { input, overlay };
}

test("pressing Enter after a summon retracts the dropdown and new-line prose never reopens it", async ({ page }) => {
  const { input, overlay } = await pickCodexSummon(page);

  // Pressing Enter splits onto a new paragraph and immediately retracts the condition list.
  await input.press("Enter");
  await expect(overlay).toHaveCount(0);
  await input.press("Enter");
  await expect(overlay).toHaveCount(0);

  // Words on later lines — even ones matching launch field names or values — never reopen it.
  await input.pressSequentially("model");
  await expect(overlay).toHaveCount(0);
  await input.pressSequentially(" My Mac");
  await expect(overlay).toHaveCount(0);
});

test("Escape stays dismissed while typing prose after a summon, and full-width ＠ opens completion", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const overlay = page.locator(".app-mention-suggestions");
  await input.click();
  await input.pressSequentially("@codex ");
  await expect(overlay.getByRole("option").filter({ hasText: "model:test-model" })).toBeVisible();

  // Escape dismisses condition completion even when the next typed word starts like a condition field.
  await input.press("Escape");
  await expect(overlay).toHaveCount(0);
  await input.pressSequentially("model ");
  await expect(overlay).toHaveCount(0);

  // Starting a fresh full-width ＠ opens completion again and normalizes to ASCII `@codex `.
  await input.pressSequentially("＠cod");
  await expect(overlay.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();
  await input.press("Tab");
  await expectDraft(input, "@codex model @codex ");
});

test("pressing Space after picking a summon dismisses optional parameters cleanly without double spacing", async ({ page }) => {
  const { input, overlay } = await pickCodexSummon(page);

  // Pressing Space dismisses the lingering parameter list without inserting a duplicate space.
  await input.press("Space");
  await expect(overlay).toHaveCount(0);
  await expectDraft(input, "@codex ");

  // Typing prose afterwards keeps the parameter list closed.
  await input.pressSequentially("model check");
  await expect(overlay).toHaveCount(0);
  await expectDraft(input, "@codex model check");
});

function e2eMessagePayload(messageId: string, body: string) {
  return {
    message: {
      messageId,
      channelId: E2E_CHANNEL.id,
      sequence: 1,
      from: { kind: "user", userId: "e2e-user", email: "e2e@example.com", label: "E2E Tester" },
      body,
      sentAt: "2026-07-01T00:00:00.000Z",
    },
  };
}

async function stubLiveTyping(page: Page, id: string, messageId: string, first: string) {
  const path = "**/api/xmatrix/channels/channel-general/messages";
  const payload = e2eMessagePayload(messageId, first);
  await fixtureJson(page, `${id}-post`, path, payload, { method: "POST" });
  await fixtureRule(page, {
    id: `${id}-patch`, pattern: `${path}/${messageId}`, method: "PATCH",
    responder: { kind: "messageEdit", message: payload.message },
  });
}

async function openTailAndPickCodex(page: Page, prefix = "") {
  const input = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor]').first();
  const overlay = page.locator(".app-mention-suggestions");
  await input.click();
  await input.pressSequentially(`${prefix}@cod`);
  await expect(overlay.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, `${prefix}@codex `);
  return { input, overlay };
}

test("end-of-line @ declarations in lists and headings preserve trailing space so Enter lands and inserts a new line", async ({ page }) => {
  await stubLiveTyping(page, "list", "list-msg-1", "1");
  const { input, overlay } = await openTailAndPickCodex(page, "1. check ");
  // First Enter lands the command and dismisses passive parameter completion; second Enter creates item 2.
  await input.press("Enter");
  await expect(overlay).toHaveCount(0);
  await expect.poll(async () => (await fixtureRequestBodies(page, "list-post")).length).toBe(1);
  await input.press("Enter");
  await input.pressSequentially("second @codex model:tes");
  await expect(overlay.getByRole("option").filter({ hasText: "model:test-model" })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, "1. check @codex \n2. second @codex model:test-model ");
  await input.press("Enter");
  await expect(overlay).toHaveCount(0);
  // Earlier edits stream prose. Exactly one edit confirms the second command.
  await expect.poll(async () => (await fixtureRequestBodies(page, "list-patch"))
    .filter(request => String(request.body).includes("model:test-model"))).toEqual([
      expect.objectContaining({ body: expect.stringMatching(/second @codex model:test-model$/u) }),
    ]);
  await input.press("Enter");
  await input.pressSequentially("third item");
  await expectDraft(input, "1. check @codex \n2. second @codex model:test-model \n3. third item");
});

test("end-of-line @ declaration before another paragraph inserts a space and lets Enter split the line", async ({ page }) => {
  await stubLiveTyping(page, "paragraph", "paragraph-1", "l");
  const input = page.getByTestId("document-tail-slot").locator("[data-live-block-editor]");
  const overlay = page.locator(".app-mention-suggestions");
  await input.click();
  await input.pressSequentially("line one @codex");
  await input.press("Escape");
  await expect(overlay).toHaveCount(0);
  await input.press("Enter");
  await input.press("Enter");
  await input.pressSequentially("line two");

  // Place caret right at the end of `@codex` on line 1 (directly before the second paragraph).
  const eolOffset = "line one @codex".length;
  await setDraftSelection(input, eolOffset);
  await expect(overlay.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();

  // First Enter accepts `@codex` and appends a horizontal space before `\n\n` instead of looping.
  await input.press("Enter");
  await expectDraft(input, "line one @codex \n\nline two");

  // Next Enter splits line 1 onto a new paragraph (since `@codex` was already landed above).
  await input.press("Enter");
  await input.pressSequentially("middle line");
  await expectDraft(input, "line one @codex \n\nmiddle line\n\nline two");
});

test("landed end-of-line summon never reopens Condition dropdown on canvas click or caret return, and canvas click dismisses open dropdown", async ({ page }) => {
  await stubLiveTyping(page, "eol", "eol-msg-1", "第");
  const input = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor]').first();
  const overlay = page.locator(".app-mention-suggestions");
  await input.click();
  await input.pressSequentially("第一行末尾召唤 @cod");
  await expect(overlay.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, "第一行末尾召唤 @codex ");
  await expect(overlay.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();

  // Clicking the empty document canvas below line 1 dismisses the open Condition dropdown instead of reopening it.
  const canvasBox = await page.locator(".app-message-timeline").boundingBox();
  expect(canvasBox).not.toBeNull();
  await page.mouse.click(canvasBox!.x + canvasBox!.width / 2, canvasBox!.y + canvasBox!.height - 40);
  await expect(overlay).toHaveCount(0);

  // Landing the summon via Enter commits it, closes Condition, and returning to line 1 end never reopens Condition.
  await input.press("Enter");
  await expect(overlay).toHaveCount(0);
  await expect.poll(async () => (await fixtureRequestBodies(page, "eol-post")).length).toBe(1);

  await expect.poll(async () => (await fixtureRequestBodies(page, "eol-patch")).at(-1)?.body)
    .toBe("第一行末尾召唤 @codex");
  const endOffset = "第一行末尾召唤 @codex ".length;
  await setDraftSelection(input, endOffset, endOffset);
  await expect(overlay).toHaveCount(0);

  // Clicking the blank canvas again keeps Condition closed, and Enter inserts a new line cleanly.
  await page.mouse.click(canvasBox!.x + canvasBox!.width / 2, canvasBox!.y + canvasBox!.height - 40);
  await expect(overlay).toHaveCount(0);
  await input.press("Enter");
  await input.pressSequentially("第二行");
  await expectDraft(input, "第一行末尾召唤 @codex \n\n第二行");
});

for (const body of ["查", "查一下 @antigravity:37"]) {
  test(`confirmed Flow input reaches the Hub without advancing the clock: ${body}`, async ({ page }) => {
    const path = "**/api/xmatrix/channels/channel-general/messages";
    await fixtureJson(page, "first-input", path, e2eMessagePayload("first", body), { method: "POST" });
    const input = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor]').first();
    await input.click();
    await page.clock.install();
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
    await page.keyboard.insertText(body);
    await expect.poll(() => fixtureRequestBodies(page, "first-input"), { timeout: 3000 }).toEqual([
      expect.objectContaining({ body }),
    ]);
    await page.clock.resume();
  });
}

test("a mention typed during the first save follows its receipt without a pause or another append", async ({ page }) => {
  const path = "**/api/xmatrix/channels/channel-general/messages";
  const first = "查";
  const body = first + "一下 @antigravity:37";
  await fixtureRule(page, {
    id: "opening", pattern: path, method: "POST",
    responder: { kind: "deferred", status: 200, json: e2eMessagePayload("first", first) },
  });
  await fixtureJson(page, "edit", `${path}/first`, e2eMessagePayload("first", body), { method: "PATCH" });
  const input = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor]').first();
  await input.click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 10_000));
  await page.keyboard.insertText(first);
  await expect.poll(() => fixtureRequestBodies(page, "opening")).toEqual([expect.objectContaining({ body: first })]);
  await page.keyboard.insertText(body.slice(first.length));
  await releaseFixture(page, "opening");
  await expect.poll(() => fixtureRequestBodies(page, "edit")).toEqual([expect.objectContaining({ body, baseBody: first })]);
  expect(await fixtureRequests(page, "opening")).toHaveLength(1);
  await expect(input).toBeFocused();
  await page.clock.resume();
});

test("pressing Enter while an earlier commit is in flight dismisses Condition immediately and lets the next Enter split the line", async ({ page }) => {
  await fixtureRule(page, {
    id: "inflight-post",
    pattern: "**/api/xmatrix/channels/channel-general/messages",
    method: "POST",
    responder: {
      kind: "deferred",
      status: 200,
      json: e2eMessagePayload("inflight-msg-1", "第一行"),
    },
  });
  await fixtureJson(
    page,
    "inflight-patch",
    "**/api/xmatrix/channels/channel-general/messages/**",
    e2eMessagePayload("inflight-msg-1", "第一行 @codex\n\n第二行"),
    { method: "PATCH" },
  );

  const input = page.locator('[data-testid="document-tail-slot"] [data-live-block-editor]').first();
  const overlay = page.locator(".app-mention-suggestions");
  await input.click();
  await input.pressSequentially("第一行 ");
  // The first input starts a POST that remains in flight through confirmation.
  await expect.poll(async () => (await fixtureRequests(page, "inflight-post")).length).toBe(1);

  await input.pressSequentially("@cod");
  await expect(overlay.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, "第一行 @codex ");
  await expect(overlay.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();

  // First Enter queues the shortcut landing while POST is in flight and immediately dismisses Condition.
  await input.press("Enter");
  await expect(overlay).toHaveCount(0);

  // Second Enter splits onto line 2 immediately without waiting for the in-flight POST.
  await input.press("Enter");
  await input.pressSequentially("第二行");
  await expectDraft(input, "第一行 @codex \n\n第二行");

  await releaseFixture(page, "inflight-post");
  await expect.poll(async () => (await fixtureRequestBodies(page, "inflight-patch")).length).toBe(1);
});

test("declarative expression edits stay in draft across blur until confirmed with Enter, and editing a landed summon re-enters draft", async ({ page }) => {
  await fixtureJson(
    page,
    "draft-post",
    "**/api/xmatrix/channels/channel-general/messages",
    e2eMessagePayload("draft-msg-1", "@codex "),
    { method: "POST" },
  );
  await fixtureJson(
    page,
    "draft-patch",
    "**/api/xmatrix/channels/channel-general/messages/**",
    e2eMessagePayload("draft-msg-1", "@codex model:test-model "),
    { method: "PATCH" },
  );

  const { input, overlay } = await openTailAndPickCodex(page);
  const editorWrap = page.locator('[data-live-block-editor-wrap="insert"]').first();
  // Unlanded summon is in draft state with dashed outline and a keyboard hint.
  await expect(input.locator('[data-command-state="editing"]')).toHaveCount(1);
  await expect(input.getByTestId("live-block-command-land-hint")).toHaveCount(0);
  await expect(editorWrap.getByTestId("live-block-command-land-hint")).toBeVisible();

  // Clicking outside (blur) before pressing Enter must NEVER silently post/execute the unlanded summon,
  // and the non-interactive hint remains with the draft.
  await page.locator(".app-panel-header").first().click();
  await page.waitForTimeout(600);
  expect((await fixtureRequestBodies(page, "draft-post")).length).toBe(0);
  await expect(editorWrap.getByTestId("live-block-command-land-hint")).toBeVisible();

  // Focusing back and pressing Enter lands the summon cleanly with launch enabled (never `launch: false`).
  await input.click();
  await input.press("Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "draft-post")).length).toBe(1);
  const [postBody] = await fixtureRequestBodies(page, "draft-post");
  expect(postBody).toMatchObject({ body: "@codex" });
  expect((postBody as { launch?: boolean }).launch).not.toBe(false);
  expect(postBody).not.toHaveProperty("notifyAgents");
  await expect(input.locator('[data-command-state="editing"]')).toHaveCount(0);
  await expect(editorWrap.getByTestId("live-block-command-land-hint")).toHaveCount(0);

  // Editing the landed summon by adding `model:test-model` re-enters draft state and waits for Enter even across blur.
  await input.pressSequentially("model:tes");
  await expect(overlay.getByRole("option").filter({ hasText: "model:test-model" })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, "@codex model:test-model ");
  await expect(input.locator('[data-command-state="editing"]')).toHaveCount(1);
  await expect(editorWrap.getByTestId("live-block-command-land-hint")).toBeVisible();
  await page.locator(".app-panel-header").first().click();
  await page.waitForTimeout(600);
  expect((await fixtureRequestBodies(page, "draft-patch")).length).toBe(0);

  // Focusing back and pressing Enter lands the edited summon; editing state clears.
  await input.click();
  await input.press("Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "draft-patch")).length).toBe(1);
  const [patchBody] = await fixtureRequestBodies(page, "draft-patch");
  expect(patchBody).toMatchObject({ body: "@codex model:test-model" });
  await expect(input.locator('[data-command-state="editing"]')).toHaveCount(0);
  await expect(editorWrap.getByTestId("live-block-command-land-hint")).toHaveCount(0);
});

test("condition-first summons and post-parameter bare-value completion work across CJK IME composition and consecutive @ summons", async ({ page }) => {
  const input = page.locator('[data-live-block-editor="insert"]').first();
  const overlay = page.locator(".app-mention-suggestions");

  // Condition-first `@Mac` -> `@machine:"My Mac" `, followed by bare value `xmat` -> `repo:owner/xmatrix `.
  await input.click();
  await input.pressSequentially("@Mac");
  await overlay.getByRole("option").filter({ hasText: "@machine:My Mac" }).click();
  await expectDraft(input, '@machine:"My Mac" ');

  // Simulate CJK IME composition starting on the trailing space after a parameter, then committing bare value `xmat`.
  await input.evaluate((node) => {
    node.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
  });
  await expect(overlay).toHaveCount(0);
  await input.evaluate((node) => {
    node.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "xmat" }));
  });
  await input.pressSequentially("xmat");
  await expect(overlay.getByRole("option").filter({ hasText: "repo:owner/xmatrix" })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, '@machine:"My Mac" repo:owner/xmatrix ');

  // A bare value after a second parameter (`high`) completes `effort:high`.
  await input.pressSequentially("high");
  await expect(overlay.getByRole("option").filter({ hasText: "effort:high" })).toBeVisible();
  await input.press("Enter");
  await expectDraft(input, '@machine:"My Mac" repo:owner/xmatrix effort:high ');

  // Typing a fresh `@Mac` right after an existing summon starts a separate condition-first summon.
  await input.pressSequentially("@Mac");
  await overlay.getByRole("option").filter({ hasText: "@machine:My Mac" }).click();
  await expectDraft(input, '@machine:"My Mac" repo:owner/xmatrix effort:high @machine:"My Mac" ');
});
