import type { DesktopAgentPresetDiscovery } from "../src/lib/desktop/bridge";
import { expect, test } from "./fixtures";
import {
  E2E_CHANNEL, E2E_DESKTOP_CONTEXT, E2E_MOBILE_CONTEXT, E2E_NOW, E2E_SPACE, E2E_USER_SENDER, fixtureChannelCatalog, fixtureJson,
  fixtureRequestBodies, fixtureRequests, fixtureRule, fixtureUnconfirmedAccessEach, harnessRegistrations, installWorkspaceStubs, openWorkspaceWithStubs,
  releaseFixture,
} from "./workspace-fixtures";

const WELCOME = { ...E2E_CHANNEL, id: "channel-welcome", metadata: { welcome: true }, name: "Welcome to xMatrix", mode: "closed",
  messageCount: 1, lastMessageSequence: 1, updatedAt: E2E_NOW };
const XMATRIX = { identityId: "user:e2e-user", kind: "user", userId: "e2e-user", email: "e2e@xmatrix.test",
  label: "xMatrix", name: "xMatrix", avatarUrl: "/brand/xmatrix-management-icon.png" };
const step = (sequence: number, stage: string, body: string) => ({
  messageId: `system:welcome:${WELCOME.id}:${stage}`, channelId: WELCOME.id, sequence, body, sentAt: E2E_NOW, from: XMATRIX,
  metadata: { kind: "xmatrix.onboarding.v1", stage, xmatrixSystemNotice: true, xmatrixProvenance: "system_fact" },
});
const BRING = step(1, "bring-agents", "Bring your agents into xMatrix.");
const IN = step(2, "agents-in", "@codex is in. Mention it here to give it work.");

const laptop = () => ({
  id: "daemon-laptop", userId: "e2e-user", email: "e2e@xmatrix.test", name: "Laptop", machineId: "machine:laptop",
  machineName: "Laptop", hostId: "host-laptop", hostName: "Laptop", status: "online", connectedAt: E2E_NOW,
  lastSeenAt: new Date().toISOString(), metadata: {},
});

async function welcomeOnFirstOpen(page: import("@playwright/test").Page, machineDaemons?: ReturnType<typeof laptop>[]) {
  await installWorkspaceStubs(page, { spaces: [E2E_SPACE], machineDaemons });
  await fixtureRule(page, { id: "welcome", pattern: `**/api/xmatrix/spaces/${E2E_SPACE.id}/welcome`, method: "POST",
    responder: { kind: "deferred", json: { channelId: WELCOME.id } } });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect.poll(async () => (await fixtureRequests(page, "welcome")).length, { timeout: 20_000 }).toBe(1);
  // While the Hub answers, nothing stands in for the conversation it makes.
  await expect(page.getByTestId("connect-machine")).not.toBeVisible();
  await fixtureChannelCatalog(page, "channel-catalog", [WELCOME]);
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, { messages: [BRING], hasMore: false });
  await releaseFixture(page, "welcome");
}

/* The welcome once an agent is in: both steps written, a send to answer
   (with the message `sent`, when given, as the Hub stores it), and the
   conversation open. Returns the agents-in step. */
async function welcomeWithAgentIn(page: import("@playwright/test").Page,
  { harness = "codex", channel = {}, funnel = false, sent, login, repositories, machineName = "Workstation", firstStepOnly = false, otherChannels = [] }:
  { harness?: string | string[]; channel?: object; funnel?: boolean; sent?: string; login?: string; repositories?: object; machineName?: string;
    firstStepOnly?: boolean; otherChannels?: object[] } = {}) {
  const harnesses = Array.isArray(harness) ? harness : [harness];
  // With `login`, the agent is the person's own and its machine reports that sign-in state.
  const registrations = harnessRegistrations(harnesses).map(registration => ({
    ...registration, machineName, key: login ? { ...registration.key, ownerUserId: "e2e-user" } : registration.key,
  }));
  const machineDaemons = login ? [{ id: "daemon-1", userId: "e2e-user", email: "e2e@xmatrix.test", name: "Workstation",
    machineId: "machine", machineName: "Workstation", hostId: "host-1", hostName: "Workstation", status: "online",
    connectedAt: E2E_NOW, lastSeenAt: new Date().toISOString(), daemonVersion: "1.0.546",
    metadata: { platform: "macos", capabilities: ["machine_harness_action_v1", "machine_harness_login_v1"],
      harnesses: { schemaVersion: 1, capturedAt: E2E_NOW, items:
        harnesses.map((id) => ({ id, installed: true, probeStatus: "ok", version: "2.1.170", login })) } } }] : undefined;
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], registrations, machineDaemons,
    channels: [{ ...WELCOME, messageCount: firstStepOnly ? 1 : 2, lastMessageSequence: firstStepOnly ? 1 : 2, ...channel }, ...otherChannels] });
  await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`,
    { messages: firstStepOnly ? [BRING] : [BRING, IN], hasMore: false });
  await fixtureJson(page, "send", `**/api/xmatrix/channels/${WELCOME.id}/messages`, { message: sent === undefined ? { id: "sent" }
    : { messageId: "sent", channelId: WELCOME.id, sequence: 3, body: sent, sentAt: E2E_NOW,
      from: { ...E2E_USER_SENDER, identityId: "user:e2e-user" } } }, { method: "POST" });
  if (repositories) await fixtureJson(page, "repositories", "**/page-migration/import/repositories", repositories);
  if (funnel) await fixtureRule(page, { id: "funnel", pattern: "**/api/xmatrix/observable/onboarding-step", method: "POST",
    responder: { kind: "static", status: 202, json: {} } });
  await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");
  return page.locator('[data-onboarding-stage="agents-in"]');
}

for (const [name, context] of [["desktop", E2E_DESKTOP_CONTEXT], ["phone", E2E_MOBILE_CONTEXT]] as const) {
  test.describe(`${name} first welcome`, () => {
    test.use(context);

    test("long machine names and eleven enabled agents do not crowd the step titles", async ({ page }) => {
      const harness = ["antigravity", "auggie", "claude", "codex", "copilot", "cursor", "deepseek", "gemini", "grok", "kimi", "opencode"];
      const machineName = name === "phone" ? "workstation".repeat(6) : "Daniels-MacBook-Air.local";
      const ready = await welcomeWithAgentIn(page, { harness, machineName });
      await expect(ready).toContainText("@opencode");
      const setup = page.getByTestId("connect-machine");
      await expect(setup).toContainText(machineName);
      await page.screenshot({ path: test.info().outputPath("welcome-many.png") });
      const row = setup.getByRole("listitem").last();
      const title = row.getByText("Agents", { exact: true });
      await expect(title).toBeVisible();
      expect(await title.evaluate(el => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThanOrEqual(2);
      expect(await setup.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await expect(row).toContainText("11 enabled");
      await expect(row).not.toContainText("antigravity");
    });

    test("the first Flow action retires when the viewer creates a Flow", async ({ page }) => {
      const peer = { ...E2E_CHANNEL, id: "peer-flow", createdBy: "another-user" };
      // Exercise both the stored step and the recovered guide.
      const guide = await welcomeWithAgentIn(page, {
        firstStepOnly: name === "phone", otherChannels: [peer],
        repositories: { repos: [], repoStatus: "not-connected" },
      });
      const start = guide.getByTestId("onboarding-start-first-flow");
      const connect = guide.getByRole("button", { name: "Connect GitHub", exact: true });
      await expect(start).toBeVisible();
      await expect(connect).toBeVisible();
      const firstButton = (await start.boundingBox())!;
      const githubButton = (await connect.boundingBox())!;
      expect(githubButton.x).toBeCloseTo(firstButton.x, 0);
      expect(githubButton.height).toBeCloseTo(firstButton.height, 0);
      await fixtureChannelCatalog(page, "with-own-flow", [WELCOME, peer, { ...E2E_CHANNEL, mode: "closed" }]);
      await page.evaluate(spaceId => window.dispatchEvent(new CustomEvent(
        "xmatrix:channel-catalog-change", { detail: { spaceId, kind: "structure" } },
      )), E2E_SPACE.id);
      await expect(start).toHaveCount(0);
      await expect(guide.getByTestId("welcome-examples")).toBeVisible();
      await page.reload();
      await expect(guide.getByTestId("welcome-examples")).toBeVisible();
      await expect(connect).toBeVisible();
      await expect(start).toHaveCount(0);
      const setup = page.getByTestId("connect-machine");
      await expect(setup).toBeVisible();
      expect((await setup.boundingBox())!.y).toBeLessThan((await guide.boundingBox())!.y);
      await page.screenshot({ path: test.info().outputPath("welcome-after-first-flow.png"), scale: "css" });
    });

    test("a cleared welcome keeps setup outside editable blocks", async ({ page }) => {
      await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], registrations: [], machineDaemons: [],
        channels: [{ ...WELCOME, name: "My setup" }] });
      await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, { messages: [], hasMore: false });
      await page.goto("/app/personal-sspaceperso/channels/my-setup-cchannelwel");
      const welcome = page.getByTestId("connect-machine");
      await expect(welcome).toBeVisible({ timeout: 20_000 });
      await expect(welcome).toContainText("Bring your agents into xMatrix");
      await expect(welcome.locator("xpath=ancestor::*[@contenteditable='true']")).toHaveCount(0);
      await expect(page.getByTestId("welcome-examples")).toHaveCount(0);
    });

    test("an enabled agent can be signed in before any agent can take work", async ({ page }) => {
      await welcomeWithAgentIn(page, { harness: "claude", login: "signed_out", firstStepOnly: true });
      const welcome = page.getByTestId("connect-machine");
      await expect(welcome).toContainText("Claude Code on Workstation is not signed in, so it cannot take work yet.");
      await expect(welcome.getByRole("listitem").last()).toContainText("1 enabled");
      await expect(welcome.locator("pre")).toHaveCount(0);
      await expect(page.locator('[data-onboarding-stage="agents-in"]')).toHaveCount(0);
      const start = "harness:00000000-0000-4000-8000-0000000000c1";
      await fixtureJson(page, "welcome-sign-in", "**/api/xmatrix/machine-daemons/harness-actions",
        { controlId: start, status: "queued" }, { method: "POST" });
      await fixtureJson(page, "welcome-sign-in-status", `**/api/xmatrix/machine-daemons/harness-actions/${start}`,
        { controlId: start, presetId: "claude", action: "login_start", status: "queued" });
      await welcome.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(welcome.getByRole("button", { name: "Starting sign-in…", exact: true })).toBeVisible();
      expect(await fixtureRequestBodies(page, "welcome-sign-in")).toEqual([
        { machineId: "machine", hostId: "host-1", presetId: "claude", action: "login_start" },
      ]);
    });
  });
}

test.describe("desktop", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("a new personal Space opens xMatrix's welcome, which brings the agents in", async ({ page }) => {
    await welcomeOnFirstOpen(page);
    const welcome = page.getByTestId("connect-machine");
    await expect(welcome).toBeVisible({ timeout: 20_000 });
    await expect(welcome).toContainText("Bring your agents into xMatrix.");
    await expect(page.getByText("Welcome to xMatrix").first()).toBeVisible();
  });

  test("missing completion step offers one guide and copies an example without sending it", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await welcomeWithAgentIn(page, { harness: "claude", firstStepOnly: true });
    await expect(page.getByTestId("connect-machine")).toHaveCount(1);
    await expect(page.getByTestId("onboarding-start-first-flow")).toBeVisible();
    const guide = page.getByTestId("welcome-examples");
    await expect(guide).toContainText("delete this welcome flow");
    const copy = guide.getByRole("button", { name: "Copy Organize a project" });
    await expect(copy).toBeHidden();
    await guide.locator("summary").click();
    await copy.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^@claude Use the notes/u);
    await expect(guide.getByRole("link", { name: "Import existing documents" })).toHaveAttribute("href", "/import");
    await expect(guide.getByRole("link", { name: "Project wiki tutorial" })).toHaveAttribute("href", /\/docs\/project-wiki$/u);
    expect(await fixtureRequests(page, "send")).toHaveLength(0);
  });

  test("a same-named ordinary flow has no guide", async ({ page }) => {
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [{ ...WELCOME, metadata: {} }] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`,
      { messages: [{ ...BRING, messageId: "note", from: E2E_USER_SENDER, metadata: {}, body: "My own text" }], hasMore: false });
    await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");
    await expect(page.getByText("My own text", { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId("connect-machine")).toHaveCount(0);
    await expect(page.getByTestId("welcome-examples")).toHaveCount(0);
  });

  test("guide actions work while the owner's edit and recall actions are absent", async ({ page }) => {
    const agentsIn = await welcomeWithAgentIn(page);
    await agentsIn.getByText(/@codex is in/u).click({ button: "right" });
    const menu = page.getByTestId("block-context-menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: /^(Edit|Recall)$/u })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByTestId("document-tail-trigger").click();
    const tail = page.getByTestId("document-tail-slot").locator('[contenteditable="true"]').first();
    await tail.click();
    await page.keyboard.press("Backspace");
    await expect(agentsIn).toBeVisible();
    await expect(page.locator('[data-live-block-editor="edit"]')).toHaveCount(0);
    await agentsIn.getByText("Try these examples").click();
    await expect(agentsIn.getByText("Organize a project", { exact: true })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("welcome-guide.png") });
  });

  test("once an agent is in, xMatrix says so in one line, and the composer below says how to give it work", async ({ page }) => {
    const agentsIn = await welcomeWithAgentIn(page);
    await expect(agentsIn).toHaveText(/^@codex is in\. Mention it here to give it work\./u, { timeout: 20_000 });
    await expect(page.getByTestId("welcome-examples")).toHaveCount(1);
    await expect(page.getByTestId("connect-machine")).toHaveCount(1);
    // Examples stay collapsed until requested.
    await expect(agentsIn.locator("li")).toHaveCount(0);
    await expect(agentsIn.getByRole("button", { name: /new conversation|together|Write something|another computer/u })).toHaveCount(0);
  });

  test("an agent whose program is signed out is named with its machine and signed in here", async ({ page }) => {
    const agentsIn = await welcomeWithAgentIn(page, { harness: "claude", login: "signed_out" });
    await expect(agentsIn).toContainText("Claude Code on Workstation is not signed in, so it cannot take work yet.",
      { timeout: 20_000 });
    await expect(agentsIn.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    // A person who does not mean to use it turns it off instead.
    await expect(agentsIn.getByRole("button", { name: "Disable Claude Code on Workstation", exact: true })).toBeVisible();
    await expect(agentsIn).not.toContainText("is in. Mention it here");
  });

  test("a signed-in agent of the person's own is in", async ({ page }) => {
    const agentsIn = await welcomeWithAgentIn(page, { harness: "claude", login: "signed_in" });
    await expect(agentsIn).toContainText("@claude is in. Mention it here to give it work", { timeout: 20_000 });
    await expect(page.getByTestId("signed-out-agent")).toHaveCount(0);
  });

  test("a Space without GitHub is offered the connect, for agents to work across its repositories", async ({ page }) => {
    const agentsIn = await welcomeWithAgentIn(page, { repositories: { repos: [], repoStatus: "not-connected" } });
    const card = agentsIn.getByTestId("bring-work-in");
    const connect = card.getByRole("button", { name: "Connect GitHub", exact: true });
    await expect(connect).toHaveText("Connect GitHub");
    await expect(card.getByText("Connect GitHub so agents can work in several repositories in parallel.", { exact: true })).toBeVisible();
    await fixtureRule(page, { id: "github-install", pattern: `**/api/xmatrix/apps/github/install?spaceId=${E2E_SPACE.id}`,
      method: "GET", responder: { kind: "deferred", json: {} } });
    await connect.click();
    await expect(connect).toBeDisabled();
    await releaseFixture(page, "github-install");
    await expect(connect).toBeEnabled();
    expect(await fixtureRequests(page, "github-install")).toHaveLength(1);
  });

  test("once GitHub is connected, the welcome says nothing more about it", async ({ page }) => {
    const agentsIn = await welcomeWithAgentIn(page,
      { repositories: { repos: [{ value: "acme/site" }, { value: "acme/api" }], repoStatus: "authorized" } });
    await expect(agentsIn).toContainText("@codex is in.", { timeout: 20_000 });
    await expect(agentsIn.getByTestId("bring-work-in")).toHaveCount(0);
    await expect(agentsIn.getByRole("button", { name: "acme/api" })).toHaveCount(0);
  });
});

test.describe("an agent too old for xMatrix", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  test("is named with its version and updated in place, and nothing is sent to it before", async ({ page }) => {
    const daemon = {
      ...laptop(), daemonVersion: "1.0.515",
      metadata: { platform: "macos", capabilities: ["machine_harness_action_v1"], harnesses: { schemaVersion: 1, capturedAt: E2E_NOW,
        items: [{ id: "claude", installed: true, probeStatus: "ok", version: "2.1.302" },
          { id: "cursor", installed: true, probeStatus: "ok", version: "2025.09.12-4852336" }] } },
    };
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [WELCOME], machineDaemons: [daemon] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, { messages: [BRING], hasMore: false });
    await fixtureRule(page, { id: "update", pattern: "**/api/xmatrix/machine-daemons/harness-actions", method: "POST",
      responder: { kind: "static", status: 202, json: { controlId: "control-update", status: "queued" } } });
    await fixtureJson(page, "update-status", "**/api/xmatrix/machine-daemons/harness-actions/control-update",
      { controlId: "control-update", presetId: "cursor", action: "update", status: "succeeded" });
    await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");
    const welcome = page.getByTestId("connect-machine");
    await expect(welcome).toContainText("Found Claude Code and Cursor.", { timeout: 20_000 });
    await expect(welcome).toContainText("Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later.");
    await welcome.getByRole("button", { name: "Update Cursor CLI" }).click();
    await expect.poll(() => fixtureRequestBodies(page, "update")).toEqual([
      { machineId: "machine:laptop", hostId: "host-laptop", presetId: "cursor", action: "update" },
    ]);
  });
});

test.describe("found agents inline configuration", () => {
  test.use(E2E_MOBILE_CONTEXT);

  const laptopDaemonWith = (items: Array<Record<string, unknown>>, withLogin = false) => ({
    ...laptop(),
    ...(withLogin ? { daemonVersion: "1.0.546" } : {}),
    metadata: {
      platform: "macos",
      ...(withLogin ? { capabilities: ["machine_harness_action_v1", "machine_harness_login_v1"] } : {}),
      harnesses: { schemaVersion: 1, capturedAt: E2E_NOW, items },
    },
  });

  const ownedRegistrations = (harnesses: string[], machineId = "machine:laptop", machineName = "Laptop") =>
    harnessRegistrations(harnesses).map((registration) => ({
      ...registration,
      key: { ...registration.key, ownerUserId: "e2e-user", machineId },
      machineName,
      canManageOwnerGrant: true,
      canConfigureSpace: true,
      canRemoveFromSpace: true,
    }));

  test("lists found agents right after Found and applies inline selection and access without a modal", async ({ page }) => {
    const daemon = laptopDaemonWith([
      { id: "claude", installed: true, probeStatus: "ok", login: "signed_in", version: "2.1.302" },
      { id: "codex", installed: true, probeStatus: "ok", login: "signed_in", version: "0.145.0" },
      { id: "deepseek", installed: true, probeStatus: "ok", login: "signed_in", version: "1.0.0" },
    ]);
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [WELCOME], machineDaemons: [daemon] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, { messages: [BRING], hasMore: false });
    await fixtureUnconfirmedAccessEach(page, ["claude", "codex", "deepseek"]);
    await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");

    const list = page.getByTestId("found-agents-list");
    await expect(list).toBeVisible({ timeout: 20_000 });
    await expect(list.getByTestId("found-agent-row")).toHaveCount(3);

    // Inline details reveal exact launch parameters before bringing agents in.
    const codexRow = list.locator('[data-testid="found-agent-row"][data-harness="codex"]');
    await codexRow.getByRole("button", { name: "Details" }).click();
    await expect(codexRow.getByTestId("agent-access-lines")).toContainText("Starts each session with sandbox=danger-full-access");

    // Configure Codex as Ask first directly in the list, and exclude DeepSeek.
    await codexRow.getByRole("radio", { name: "Ask first" }).click();
    await list.locator('[data-testid="found-agent-row"][data-harness="deepseek"]').getByRole("checkbox").uncheck();
    const submit = page.getByRole("button", { name: "Bring 2 in", exact: true });
    await expect(submit).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("found-agents-inline-mobile.png") });

    await fixtureJson(page, "enable-command", "**/api/xmatrix/spaces/*/agent-registrations/commands", { version: 1 }, { method: "POST" });
    await fixtureRule(page, {
      id: "enabled-catalog",
      pattern: /\/api\/xmatrix\/spaces\/[^/]+\/agent-registrations(?:\?[^#]*)?$/u,
      responder: {
        kind: "sequence",
        responses: [
          { json: { registrations: ownedRegistrations(["claude"]), capabilities: [] } },
          { json: { registrations: ownedRegistrations(["claude", "codex"]), capabilities: [] } },
        ],
      },
    });
    await submit.click();
    // No modal dialog pops up after clicking Bring in.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => fixtureRequestBodies(page, "enable-command")).toEqual([
      expect.objectContaining({
        action: "create",
        key: expect.objectContaining({ machineId: "machine:laptop", harness: "claude" }),
        environment: expect.objectContaining({ launch: expect.objectContaining({ access: "full" }) }),
      }),
      expect.objectContaining({
        action: "create",
        key: expect.objectContaining({ machineId: "machine:laptop", harness: "codex" }),
        environment: expect.objectContaining({ launch: expect.objectContaining({ access: "ask" }) }),
      }),
    ]);
  });

  test("marks signed-out found agents unchecked by default with inline sign-in, and deduplicates compact post-add notices", async ({ page }) => {
    const daemon = laptopDaemonWith([
      { id: "claude", installed: true, probeStatus: "ok", version: "2.1.302", login: "signed_out" },
      { id: "codex", installed: true, probeStatus: "ok", version: "0.145.0", login: "signed_in" },
      { id: "cursor", installed: true, probeStatus: "ok", version: "2026.02.01", login: "signed_out" },
    ], true);
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [WELCOME], machineDaemons: [daemon] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, { messages: [BRING], hasMore: false });
    await fixtureUnconfirmedAccessEach(page, ["codex"]);
    await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");

    const list = page.getByTestId("found-agents-list");
    await expect(list).toBeVisible({ timeout: 20_000 });
    const rows = list.getByTestId("found-agent-row");
    await expect(rows).toHaveCount(3);
    // Ready agent (Codex) is ordered first and checked; signed-out agents follow unchecked with inline Sign in.
    await expect(rows.nth(0)).toHaveAttribute("data-harness", "codex");
    await expect(rows.nth(0).getByRole("checkbox")).toBeChecked();
    await expect(rows.nth(1)).toHaveAttribute("data-harness", "claude");
    await expect(rows.nth(1).getByRole("checkbox")).not.toBeChecked();
    await expect(rows.nth(1)).toContainText("Not signed in");
    await expect(rows.nth(1).getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect(rows.nth(2)).toHaveAttribute("data-harness", "cursor");
    await expect(rows.nth(2).getByRole("checkbox")).not.toBeChecked();
    await page.screenshot({ path: test.info().outputPath("found-agents-signed-out-mobile.png") });

    const submit = page.getByRole("button", { name: "Bring 1 in", exact: true });
    await expect(submit).toBeVisible();
    await fixtureJson(page, "enable-command", "**/api/xmatrix/spaces/*/agent-registrations/commands", { version: 1 }, { method: "POST" });
    await fixtureJson(page, "enabled-catalog", /\/api\/xmatrix\/spaces\/[^/]+\/agent-registrations(?:\?[^#]*)?$/u, {
      registrations: ownedRegistrations(["codex"]),
      capabilities: [],
    });
    await submit.click();
    await expect.poll(() => fixtureRequestBodies(page, "enable-command")).toEqual([
      expect.objectContaining({
        action: "create",
        key: expect.objectContaining({ machineId: "machine:laptop", harness: "codex" }),
      }),
    ]);
  });

  test("when ready and signed-out agents coexist in welcome, signed-out items appear once below ready agents in compact rows", async ({ page }) => {
    const machineDaemons = [{
      ...laptopDaemonWith([
        { id: "codex", installed: true, probeStatus: "ok", version: "0.145.0", login: "signed_in" },
        { id: "claude", installed: true, probeStatus: "ok", version: "2.1.302", login: "signed_out" },
        { id: "cursor", installed: true, probeStatus: "ok", version: "2026.02.01", login: "signed_out" },
      ], true),
      id: "daemon-1",
      name: "Workstation",
      machineId: "machine",
      machineName: "Workstation",
      hostId: "host-1",
      hostName: "Workstation",
    }];
    await openWorkspaceWithStubs(page, {
      spaces: [E2E_SPACE],
      registrations: ownedRegistrations(["codex", "claude", "cursor"], "machine", "Workstation"),
      machineDaemons,
      channels: [{ ...WELCOME, messageCount: 2, lastMessageSequence: 2 }],
    });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, {
      messages: [BRING, IN],
      hasMore: false,
    });
    await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");

    // BringAgentsIn does not duplicate signed-out items once AgentsInMessage has ready agents.
    await expect(page.getByTestId("connect-machine").getByTestId("signed-out-agent")).toHaveCount(0, { timeout: 20_000 });
    const agentsIn = page.locator('[data-onboarding-stage="agents-in"]');
    await expect(agentsIn).toContainText("@codex is in. Mention it here to give it work.");
    const compact = agentsIn.getByTestId("signed-out-agents-compact");
    await expect(compact).toBeVisible();
    await expect(compact).toContainText("2 agents on Workstation aren't signed in yet");
    await expect(compact.getByTestId("signed-out-agent")).toHaveCount(2);
    await expect(compact.getByRole("button", { name: "Disable Claude Code on Workstation", exact: true })).toHaveText("Disable");
    await page.screenshot({ path: test.info().outputPath("welcome-signed-out-compact-mobile.png") });
  });
});

test.describe("a Mac browser", () => {
  test.use({ ...E2E_DESKTOP_CONTEXT,
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" });

  test("is offered the app first, with the terminal one click away", async ({ page }) => {
    // Most new people left within half a minute of a terminal command (11-01);
    // on a Mac or PC the app connects the computer without one.
    await welcomeOnFirstOpen(page);
    const welcome = page.getByTestId("connect-machine");
    await expect(welcome).toContainText("Get the xMatrix app on this computer", { timeout: 20_000 });
    await expect(welcome.getByRole("link", { name: "Download for macOS" })).toHaveAttribute("href", /latest-(arm64|x64)\.dmg$/u);
    await expect(welcome).not.toContainText("--connect");
    await expect(welcome).not.toContainText("Approve it here");
    await welcome.screenshot({ path: test.info().outputPath("app-first-mac.png") });
    await welcome.getByRole("button", { name: "Use a terminal instead" }).click();
    await expect(welcome).toContainText("Run this on your computer");
    await expect(welcome).toContainText("Approve it here");
  });
});

test.describe("a Windows browser in Chinese", () => {
  test.use({ ...E2E_DESKTOP_CONTEXT, locale: "zh-CN",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" });

  test("is offered the Windows installer first", async ({ page }) => {
    await welcomeOnFirstOpen(page);
    const welcome = page.getByTestId("connect-machine");
    await expect(welcome).toContainText("在这台电脑上装 xMatrix App", { timeout: 20_000 });
    await expect(welcome.getByRole("link", { name: "下载 Windows 版" })).toHaveAttribute("href", /latest-x64\.exe$/u);
    await expect(welcome.getByRole("button", { name: "改用终端" })).toBeVisible();
    await welcome.screenshot({ path: test.info().outputPath("app-first-windows-zh.png") });
  });
});

test.describe("desktop app", () => {
  test.use(E2E_DESKTOP_CONTEXT);

  async function installDesktopBridgeStub(
    page: import("@playwright/test").Page,
    options: {
      presets: DesktopAgentPresetDiscovery[];
      machineId: string;
      platform?: string;
      initialDaemonStatus?: Record<string, unknown>;
      switching?: boolean;
    },
  ) {
    await page.addInitScript(({ presets, machineId, platform, initialDaemonStatus, switching }) => {
      const now = new Date().toISOString();
      const listeners = new Set<(status: Record<string, unknown>) => void>();
      let currentStatus: Record<string, unknown> = initialDaemonStatus ?? { state: "running", pid: 1, updatedAt: now };
      (window as unknown as { pushDesktopDaemonStatus: (next: Record<string, unknown>) => void }).pushDesktopDaemonStatus = (next) => {
        currentStatus = next;
        for (const listener of listeners) listener(next);
      };
      let sessionHandoff: Record<string, unknown> | undefined;
      const calls: string[] = [];
      if (switching) Object.assign(window, { desktopCalls: calls });
      (window as unknown as Record<string, unknown>).xmatrixDesktop = {
        client: "desktop", platform,
        ...(switching ? {
          restartDaemon: async () => { calls.push("restart"); return currentStatus; },
          saveCliSession: async (payload: { forceReplaceOwner?: boolean }) => {
            calls.push(payload.forceReplaceOwner ? "force" : "probe");
            const daemon = calls.length === 1 ? "owner-busy" : "restarting";
            sessionHandoff = { userId: "e2e-user", daemon, activeRuns: 2, updatedAt: now };
            return { ok: daemon !== "owner-busy", ...sessionHandoff };
          },
        } : {}),
        getContext: async () => ({ client: "desktop", platform, version: switching ? "5.1.29-beta.60" : "5.1.26", sessionHandoff, machineId, hostId: "host-laptop",
          hostname: "Laptop", hostName: "Laptop", isPackaged: true, startUrl: "" }),
        setBadge: async () => undefined, setTitle: async () => undefined, notify: async () => true,
        openExternal: async () => undefined, checkCliInstalled: async () => ({ installed: true, version: "xmatrix 5.1.29-beta.60" }),
        openCliInstall: async () => undefined, checkForUpdates: async () => undefined,
        getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
        getDaemonStatus: async () => currentStatus,
        startDaemon: async () => { calls.push("start"); return currentStatus; },
        onDaemonStatus: (listener: (status: Record<string, unknown>) => void) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        getSetupStatus: async () => ({ setupVersion: 1, completedAt: now }),
        discoverAgentPresets: async () => presets,
      };
    }, {
      presets: options.presets,
      machineId: options.machineId,
      platform: options.platform ?? "darwin",
      initialDaemonStatus: options.initialDaemonStatus,
      switching: options.switching,
    });
  }

  async function openDesktopWelcome(page: import("@playwright/test").Page, discoveries: DesktopAgentPresetDiscovery[]) {
    const machine = laptop();
    await installDesktopBridgeStub(page, { presets: discoveries, machineId: machine.machineId });
    await welcomeOnFirstOpen(page, [machine]);
  }

  test("the desktop app keeps its own first screen, which finds this computer's agents", async ({ page }) => {
    await openDesktopWelcome(page, []);
    await expect(page.getByText("No agent runtime found on Laptop", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Welcome to xMatrix", { exact: true }).first()).toBeVisible();
    await expect(page).not.toHaveURL(/welcome/u);
  });

  test("refreshing the conversation list keeps the desktop Enable button focused", async ({ page }) => {
    await openDesktopWelcome(page, [{ presetId: "codex", displayName: "Codex", runtime: "codex", backend: "codex-app",
      runtimeAvailable: true, configDirs: [".codex"], workspaces: [] }]);
    await expect(page.getByText("Welcome to xMatrix", { exact: true }).first()).toBeVisible();
    const enable = page.getByRole("button", { name: "Enable", exact: true });
    await expect(enable).toBeEnabled();
    await enable.focus();
    await fixtureRule(page, { id: "refresh-welcome", pattern: /\/api\/xmatrix\/channels\/page\?(?!.*countsOnly=).*view=flat/u,
      responder: { kind: "channelCatalog", channels: [{ ...WELCOME, name: "Updated welcome" }], held: true } });
    await page.evaluate(spaceId => window.dispatchEvent(new CustomEvent(
      "xmatrix:channel-catalog-change", { detail: { spaceId, kind: "structure" } },
    )), E2E_SPACE.id);
    await expect.poll(async () => (await fixtureRequests(page, "refresh-welcome")).length).toBeGreaterThan(0);
    await expect(page.getByText("No conversation open", { exact: true })).toBeHidden();
    await expect(enable).toBeFocused();
    await releaseFixture(page, "refresh-welcome");
    await expect(page.getByText("Updated welcome", { exact: true }).first()).toBeVisible();
    await expect(enable).toBeFocused();
  });

  async function openDesktopHandoff(page: import("@playwright/test").Page) {
    await page.clock.install();
    await installDesktopBridgeStub(page, { presets: [], machineId: "machine:laptop", switching: true });
    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [WELCOME], machineDaemons: [] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, { messages: [BRING], hasMore: false });
    await fixtureJson(page, "cli-exchange", "**/api/xmatrix/**/exchange-session", {
      token: "fixture", refreshToken: "fixture", user: { id: "e2e-user" },
      hubUrl: "https://hub.example.test", relayUrl: "wss://relay.example.test",
    });
    await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");
  }

  test("a locked service retries the owner check once without rejoining or forcing a switch", async ({ page }) => {
    await page.addInitScript(() => {
      window.addEventListener("DOMContentLoaded", () => {
        const bridge = window.xmatrixDesktop!;
        bridge.saveCliSession = async payload => {
          (window as unknown as { desktopCalls: string[] }).desktopCalls.push(payload.forceReplaceOwner ? "force" : "check");
          throw new Error("Error invoking remote method 'desktop:save-cli-session': Error: Could not confirm which account is running the background service. Your sign-in was left unchanged. Try again when the service is ready.");
        };
      });
    });
    await openDesktopHandoff(page);
    const steps = page.getByTestId("desktop-setup-steps");
    const calls = () => page.evaluate(() => (window as unknown as { desktopCalls: string[] }).desktopCalls);
    await expect.poll(calls).toEqual(["check"]);
    await page.clock.fastForward(4000);
    await expect(steps.locator('[data-step="sign_in"]')).toHaveAttribute("data-state", "blocked");
    await expect(steps.getByRole("alert")).toHaveCount(1);
    await expect(steps).not.toContainText("Check your network");
    await page.clock.fastForward(15_000);
    expect(await calls()).toEqual(["check", "check"]);
    await fixtureJson(page, "daemons-online", "**/api/xmatrix/machine-daemons", { daemons: [laptop()] });
    await page.clock.fastForward(5000);
    await expect(steps.locator('[data-step="connect"]')).toHaveAttribute("data-state", "done");
    await expect(steps.getByRole("alert")).toHaveCount(0);
  });

  test("relaunch checks the other account once and Check again retries without forcing a switch", async ({ page }) => {
    await openDesktopHandoff(page);
    const steps = page.getByTestId("desktop-setup-steps");
    const calls = () => page.evaluate(() => (window as unknown as { desktopCalls: string[] }).desktopCalls);
    await expect(steps).toContainText("Another account is running 2 active tasks");
    page.once("dialog", dialog => dialog.dismiss());
    await steps.getByRole("button", { name: "Switch and restart" }).click();
    expect(await calls()).toEqual(["probe"]);
    await steps.getByRole("button", { name: "Check again" }).click();
    await expect(steps).toContainText("Switching this computer to your account");
    await expect(steps.getByRole("button", { name: "Check again" })).toHaveCount(0);
    await page.clock.fastForward(11_000);
    await expect(steps.getByRole("button", { name: "Check again" })).toBeEnabled();
    expect(await calls()).toEqual(["probe", "probe"]);
    await fixtureJson(page, "daemons-online", "**/api/xmatrix/machine-daemons", { daemons: [laptop()] });
    await expect(steps.locator('[data-step="connect"]')).toHaveAttribute("data-state", "done");
  });

  test("shows detailed live setup steps inside the desktop app as the daemon starts, connects, and scans", async ({ page }) => {
    await installDesktopBridgeStub(page, {
      presets: [],
      machineId: "machine:laptop",
      platform: "win32",
      initialDaemonStatus: {
        state: "starting",
        phase: "installing_cli",
        message: "Installing the xMatrix CLI from this App...",
        updatedAt: E2E_NOW,
      },
    });

    await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [WELCOME], machineDaemons: [] });
    await fixtureJson(page, "history", `**/api/xmatrix/channels/${WELCOME.id}/history**`, { messages: [BRING], hasMore: false });
    await page.goto("/app/personal-sspaceperso/channels/welcome-to-xmatrix-cchannelwel");

    const steps = page.getByTestId("desktop-setup-steps");
    await expect(steps).toBeVisible({ timeout: 20_000 });
    await expect(steps.locator('[data-step="sign_in"]')).toHaveAttribute("data-state", "done");
    await expect(steps.locator('[data-step="service"]')).toHaveAttribute("data-state", "active");
    await expect(steps).toContainText("Installing the xMatrix CLI and registering the background service…");

    // Background service comes up locally -> waiting for Hub connection
    await page.evaluate((now) => {
      (window as unknown as { pushDesktopDaemonStatus: (next: Record<string, unknown>) => void }).pushDesktopDaemonStatus({
        state: "running", phase: "running", pid: 42, updatedAt: now,
      });
    }, E2E_NOW);
    await expect(steps.locator('[data-step="service"]')).toHaveAttribute("data-state", "done");
    await expect(steps.locator('[data-step="connect"]')).toHaveAttribute("data-state", "active");
    await expect(steps).toContainText("Background service is running; connecting Laptop to your account…");

    // Hub sees the computer online without harness inventory yet -> scanning step
    await fixtureJson(page, "daemons-online", "**/api/xmatrix/machine-daemons", { daemons: [laptop()] });
    await expect(steps.locator('[data-step="connect"]')).toHaveAttribute("data-state", "done", { timeout: 10_000 });
    await expect(steps.locator('[data-step="scan"]')).toHaveAttribute("data-state", "active");
    await expect(steps).toContainText("Connected as Laptop. Scanning for installed agents…");

    // Harness inventory arrives -> advances to step 2 with detected agents
    await fixtureJson(page, "daemons-found", "**/api/xmatrix/machine-daemons", {
      daemons: [{
        ...laptop(),
        metadata: { harnesses: { schemaVersion: 1, capturedAt: E2E_NOW, items: [{ id: "claude", installed: true, probeStatus: "ok", version: "2.1.302" }] } },
      }],
    });
    const welcome = page.getByTestId("connect-machine");
    await expect(welcome).toContainText("Found Claude Code.", { timeout: 10_000 });
    // An older daemon can report an installation before it knows the login state.
    await expect(welcome.getByText("Sign-in status unknown")).toBeVisible();
    const choice = welcome.getByRole("checkbox", { name: "Claude Code" });
    await expect(choice).not.toBeChecked();
    await expect(welcome.getByRole("button", { name: "Select an agent" })).toBeDisabled();
    await choice.check();
    await expect(welcome.getByRole("button", { name: "Bring them in" })).toBeEnabled();
  });
});

test.describe("mobile", () => {
  test.use(E2E_MOBILE_CONTEXT);

  test("a phone lists xMatrix's welcome instead of an empty Space", async ({ page }) => {
    await welcomeOnFirstOpen(page);
    await expect(page.locator(".app-mobile-channel-list-pane").getByText("Welcome to xMatrix", { exact: true }))
      .toBeVisible({ timeout: 20_000 });
  });

  test("on a phone, the welcome sends the person to their computer with the same email, not a command", async ({ page }) => {
    await welcomeOnFirstOpen(page);
    await page.locator(".app-mobile-channel-list-pane").getByText("Welcome to xMatrix", { exact: true }).click({ timeout: 20_000 });
    const welcome = page.getByTestId("connect-machine");
    await expect(welcome).toContainText("On your computer, open xmatrix.page and sign in with this same email", { timeout: 20_000 });
    await expect(welcome).not.toContainText("--connect");
    await expect(welcome).not.toContainText("Approve it here");
  });
});

test.describe("a Linux browser in Chinese", () => {
  test.use({ ...E2E_DESKTOP_CONTEXT, locale: "zh-CN",
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" });

  test("is welcomed and set up in Chinese", async ({ page }) => {
    await welcomeOnFirstOpen(page);
    await expect.poll(() => fixtureRequestBodies(page, "welcome")).toEqual([{ locale: "zh" }]);
    const welcome = page.getByTestId("connect-machine");
    await expect(welcome).toContainText("把你的 Agent 带进 xMatrix。", { timeout: 20_000 });
    await expect(welcome.getByRole("link", { name: "下载 Linux 版" })).toHaveAttribute("href", /latest-x64\.AppImage$/u);
    await welcome.getByRole("button", { name: "改用终端" }).click();
    await expect(welcome).toContainText("在你的电脑上运行这条命令");
    await expect(welcome).toContainText("在这里批准");
    await expect(welcome).toContainText("下载桌面 App");
  });

  test("is told in Chinese that its agent is in", async ({ page }) => {
    const agentsIn = await welcomeWithAgentIn(page);
    await expect(page.getByTestId("connect-machine").getByText("电脑", { exact: true })).toBeVisible();
    await agentsIn.getByText("试试这些用法").click();
    await expect(agentsIn.getByRole("link", { name: "项目 Wiki 教程" })).toHaveAttribute("href", /\/zh\/docs\/project-wiki$/u);
    await expect(agentsIn).toHaveText(/^@codex 已接入。在这里 @ 它就能派活。/u, { timeout: 20_000 });
  });
});
