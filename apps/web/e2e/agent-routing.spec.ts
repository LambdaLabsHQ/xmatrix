import { expectDraft } from "./composer-draft";
import { FIXTURE_AGENT_REGISTRATION } from "./workspace-fixtures";
import { expect, test } from "./fixtures";
import { E2E_CHANNEL, E2E_SPACE, fixtureJson, fixtureRequestBodies, harnessRegistrations,
  installWorkspaceStubs } from "./workspace-fixtures";

test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
test.beforeEach(async ({ page }) => {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [E2E_CHANNEL, { ...E2E_CHANNEL, id: "channel-random", name: "random" }] });
  await fixtureJson(page, "routing-source", "**/api/xmatrix/channels/channel-general/messages",
    { message: { id: "routing-source-id" } }, { method: "POST" });
  await fixtureJson(page, "registration-catalog", "**/agent-registrations",
    { code: "registration_cutover_required", error: "Not activated" }, { status: 503 });
});

test("composer routes with @mentions and does not expose a separate auto-route form", async ({ page }) => {
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  await expect(page.locator('[data-live-block-editor="insert"]').first()).toBeVisible();
  await expect(page.getByText("Auto route this task", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send and auto route", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Model", { exact: true })).toHaveCount(0);
});


async function installCanonicalCatalog(page: import("@playwright/test").Page) {
  const locations = ["Workstation", "MacBook"].map((machineName, index) => ({
    key: { spaceId: E2E_SPACE.id, ownerUserId: `owner-${index}`, machineId: `machine-${index}`, harness: "codex" },
    displayName: "codex", ownerName: `Owner ${index + 1}`, machineName, version: 1, state: "enabled",
    models: ["same-model"], routingReady: true, canManageOwnerGrant: false, canConfigureSpace: false, canRemoveFromSpace: false,
  }));
  await fixtureJson(page, "registration-catalog", "**/agent-registrations", {
    registrations: locations, capabilities: [{ harness: "codex", models: ["same-model"], locations }],
  });
  return locations;
}

for (const mobile of [false, true]) {
 test.describe(`mention categories on ${mobile ? "mobile" : "desktop"}`, () => {
  test.use({ viewport: mobile ? { width: 393, height: 852 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile });
  test("bare @ shows active Channel instances in their own category beside a full harness catalog", async ({ page }, testInfo) => {
  const harnesses = ["claude", "codex", "cursor", "grok", "opencode", "windsurf"];
  const locations = harnessRegistrations(harnesses);
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], channels: [{ ...E2E_CHANNEL,
    memberPresence: { "agent:codex": { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", status: "busy", label: "codex",
      instances: [{ id: "instance-codex", channelInstanceId: "1", label: "codex:1", status: "busy",
        connectedAt: E2E_CHANNEL.createdAt, lastSeenAt: E2E_CHANNEL.updatedAt }] } },
  }] });
  await fixtureJson(page, "registration-catalog", "**/agent-registrations", {
    registrations: locations,
    capabilities: locations.map(location => ({ harness: location.key.harness, models: [], locations: [location] })),
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  if (mobile) {
    await page.getByTestId("document-tail-trigger").tap();
  }
  const draft = page.locator('[data-live-block-editor="insert"]').first();
  await draft.fill("@");
  await expect(page.getByRole("listbox").getByText("In this conversation", { exact: true })).toBeVisible();
  const instance = page.getByRole("option", { name: /^codex:1\s/u });
  await expect(instance).toBeVisible();
  await expect(page.locator(".app-composer-box")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("active-instance-mention.png") });
  await instance.click();
  await expectDraft(draft, "@codex:1 ");
  });
 });
}

async function canonicalComposer(page: import("@playwright/test").Page) {
  const locations = await installCanonicalCatalog(page);
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  const draft = page.locator('[data-live-block-editor="insert"]').first();
  return { draft, locations };
}

async function selectMacBook(page: import("@playwright/test").Page, draft: import("@playwright/test").Locator) {
  await draft.fill("@codex/mac");
  await page.getByRole("option", { name: /owner:Owner 2 · machine:MacBook/u }).click();
  await expect(page.getByLabel("Selected Agents", { exact: true })).toContainText("owner:Owner 2 · machine:MacBook");
}

async function sendSelectedDraft(page: import("@playwright/test").Page, draft: import("@playwright/test").Locator) {
  await draft.press("Escape"); await draft.press("ControlOrMeta+Enter");
  await expect.poll(async () => (await fixtureRequestBodies(page, "routing-source")).length).toBe(1);
  return (await fixtureRequestBodies(page, "routing-source"))[0];
}

async function expectSelectedMachineSent(page: import("@playwright/test").Page,
  draft: import("@playwright/test").Locator, key: { spaceId: string; ownerUserId: string; machineId: string; harness: string }) {
  const request = await sendSelectedDraft(page, draft);
  expect(request.invocationSelections.selections[0].target).toEqual({ kind: "registration", key });
}

test("composer sends one capability selection bound to its final message text", async ({ page }) => {
  const { draft } = await canonicalComposer(page);
  await draft.fill("@cod");
  const candidate = page.getByRole("option").filter({ hasText: /^codex$/u });
  await expect(candidate).toHaveCount(1);
  await candidate.click();
  await draft.fill("@codex fix this");
  const request = await sendSelectedDraft(page, draft);
  expect(request.body).toBe("@codex fix this");
  expect(request.invocationSelections).toMatchObject({ schemaVersion: 1, sourceRevision: 1,
    selections: [{ start: 0, end: 6, text: "@codex", target: { kind: "capability", harness: "codex" } }] });
  expect(request.invocationSelections.sourceBodyHash).toMatch(/^[a-f0-9]{64}$/u);
});

test("an edited selection is sent as written, never bound to the old pick", async ({ page }) => {
  const { draft } = await canonicalComposer(page);
  await selectMacBook(page, draft);
  await draft.fill("@changed task");
  const request = await sendSelectedDraft(page, draft);
  expect(request.body).toBe("@changed task");
  expect(request.invocationSelections).toBeUndefined();
});


for (const mobile of [false, true]) {
  test.describe(`what an agent is good at, from the mention menu, on ${mobile ? "mobile" : "desktop"}`, () => {
    test.use({ viewport: mobile ? { width: 393, height: 852 } : { width: 1280, height: 900 },
      isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    test("auto says what it reads, and an undescribed harness invites its description", async ({ page }) => {
      const locations = ["Workstation", "MacBook"].map((machineName, index) => ({
        key: { spaceId: E2E_SPACE.id, ownerUserId: `owner-${index}`, machineId: `machine-${index}`, harness: "codex" },
        displayName: "codex", ownerName: `Owner ${index + 1}`, machineName, version: 1, state: "enabled",
        models: ["same-model"], routingReady: true, canManageOwnerGrant: false, canConfigureSpace: false,
        canRemoveFromSpace: false, canDescribe: true, profile: { description: "", revision: 0 },
      }));
      await fixtureJson(page, "registration-catalog", /\/agent-registrations(?:\?[^#]*)?$/u, {
        registrations: locations, capabilities: [{ harness: "codex", models: ["same-model"], locations }],
      });
      await page.goto("/app/personal-sspaceperso/channels/channel-general");
      if (mobile) {
        await page.getByTestId("document-tail-trigger").tap();
      }
      const draft = page.locator('[data-live-block-editor="insert"]').first();
      await draft.fill("@");
      await expect(page.getByRole("option", { name: /^auto\s*Picks an Agent by what each is good at$/u })).toBeVisible();
      await expect(page.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();
      await page.getByRole("button", { name: "Say what codex is good at" }).click();
      await expect(page).toHaveURL(/\/agents\?agent=agent%3Acodex&edit=profile$/u);
      const text = page.getByLabel("What codex is good at");
      await expect(text).toHaveValue("");
      await expect(text).toBeFocused();
    });
  });
}

test("a described harness shows its description and invites no edit", async ({ page }) => {
  const locations = [{
    key: { spaceId: E2E_SPACE.id, ownerUserId: "owner-0", machineId: "machine-0", harness: "codex" },
    displayName: "codex", ownerName: "Owner 1", machineName: "Workstation", version: 1, state: "enabled",
    models: ["same-model"], routingReady: true, canManageOwnerGrant: false, canConfigureSpace: false,
    canRemoveFromSpace: false, canDescribe: true, profile: { description: "Careful code review.", revision: 2 },
  }];
  await fixtureJson(page, "registration-catalog", /\/agent-registrations(?:\?[^#]*)?$/u, {
    registrations: locations, capabilities: [{ harness: "codex", models: ["same-model"], locations }],
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  await page.locator('[data-live-block-editor="insert"]').first().fill("@");
  await expect(page.getByRole("option", { name: /codex.*Careful code review/u })).toBeVisible();
  await expect(page.getByRole("button", { name: "Say what codex is good at" })).toHaveCount(0);
});

test("an undescribed harness invites only readers who may describe it", async ({ page }) => {
  const locations = harnessRegistrations(["codex"]).map(location => ({ ...location, canDescribe: false,
    profile: { description: "", revision: 0 } }));
  await fixtureJson(page, "registration-catalog", /\/agent-registrations(?:\?[^#]*)?$/u, {
    registrations: locations, capabilities: [{ harness: "codex", models: [], locations }],
  });
  await page.goto("/app/personal-sspaceperso/channels/channel-general");
  await page.locator('[data-live-block-editor="insert"]').first().fill("@");
  await expect(page.getByRole("option").filter({ hasText: /^codex$/u })).toBeVisible();
  await expect(page.getByRole("button", { name: "Say what codex is good at" })).toHaveCount(0);
});

test.describe("what an agent is good at, in Chinese", () => {
  test.use({ locale: "zh-CN", viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  test("says the text can be written and opens the editor", async ({ page }) => {
    const locations = ["Workstation", "MacBook"].map((machineName, index) => ({
      key: { spaceId: E2E_SPACE.id, ownerUserId: `owner-${index}`, machineId: `machine-${index}`, harness: "codex" },
      displayName: "codex", ownerName: `Owner ${index + 1}`, machineName, version: 1, state: "enabled",
      models: ["same-model"], routingReady: true, canManageOwnerGrant: false, canConfigureSpace: false,
      canRemoveFromSpace: false, canDescribe: true, profile: { description: "", revision: 0 },
    }));
    await fixtureJson(page, "registration-catalog", /\/agent-registrations(?:\?[^#]*)?$/u, {
      registrations: locations, capabilities: [{ harness: "codex", models: ["same-model"], locations }],
    });
    await page.goto("/app/personal-sspaceperso/channels/channel-general");
    const draft = page.locator('[data-live-block-editor="insert"]').first();
    await draft.fill("@");
    await expect(page.getByRole("option", { name: /^auto\s*按各 Agent 适合做什么自动分配$/u })).toBeVisible();
    await page.getByRole("button", { name: "写下 codex 适合做什么" }).click();
    await expect(page).toHaveURL(/\/agents\?agent=agent%3Acodex&edit=profile$/u);
    const text = page.getByLabel("codex 适合做什么");
    await expect(text).toHaveValue("");
    await expect(text).toBeFocused();
  });
});

test("restored channel drafts keep an explicit machine selection", async ({ page }) => {
  const { draft, locations } = await canonicalComposer(page);
  await selectMacBook(page, draft);
  await draft.fill("@codex task");
  await draft.press("Escape");
  await page.getByRole("button", { name: /random/i }).first().click();
  await draft.fill("Unrelated draft");
  await page.getByRole("button", { name: /general/i }).first().click();
  await expectDraft(draft, "@codex task");
  await expectSelectedMachineSent(page, draft, locations[1].key);
});
