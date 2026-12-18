import { expect, test } from "./fixtures";
import { E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, fixtureJson, fixtureRequestBodies, fixtureRule, fixtureUnconfirmedAccess, openWorkspaceWithStubs } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

/* Lines users' Windows machines reported when the App could not start its
   background service (redacted on the machine, as the App sends them). */
const DENIED = "error: Registering Scheduled Task xmatrix-daemon failed: Register-ScheduledTask : Access is denied.\n" +
  "At ~\\AppData\\Local\\Temp\\….ps1:38 char:3\n+   Register-ScheduledTask `\n+   ~~~~~~~~~~~~~~~~~~~~~~~~\n" +
  "+ CategoryInfo          : PermissionDenied: (PS_ScheduledTask:Root/Microsoft/...S_ScheduledTask) [Register-ScheduledTask], CimException";
const IN_USE = "error: 另一个程序正在使用此文件，进程无法访问。 (os error 32)";

async function openDesktopSetup(page: Parameters<typeof openWorkspaceWithStubs>[0], failure?: { stage: string; detail: string; exitCode?: number }) {
  await page.addInitScript(({ now, failure }) => {
    // The App's bridge as a Windows desktop on its first screen: its background service failed.
    const nothing = async () => undefined;
    const context = { client: "win32", platform: "win32", version: "5.0.2", machineId: "machine:pc", hostId: "PC",
      hostName: "PC", isPackaged: true, startUrl: "" };
    const daemon = { state: failure ? "error" : "running", failure, updatedAt: now };
    (window as unknown as Record<string, unknown>).xmatrixDesktop = {
      client: context.client, platform: context.platform, getContext: async () => context,
      getDaemonStatus: async () => daemon, startDaemon: async () => daemon,
      saveCliSession: async () => { context.machineId = "machine:new"; return { ok: true, updatedAt: now }; },
      getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
      getSetupStatus: async () => ({ setupVersion: 1, completedAt: now }),
      checkCliInstalled: async () => ({ installed: true }), notify: async () => true,
      setBadge: nothing, setTitle: nothing, openExternal: nothing, openCliInstall: nothing, checkForUpdates: nothing,
      discoverAgentPresets: async () => [{ presetId: "codex", displayName: "Codex", runtime: "codex",
        runtimeAvailable: true, configDirs: [], workspaces: [] }],
    };
  }, { now: E2E_NOW, failure });
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [] });
  await fixtureJson(page, "machine-name", "**/api/xmatrix/machines/*/name", { machineId: "machine:pc", name: "PC" });
  if (!failure) {
    // The local process outlives a sign-in. Neither a previous owner nor another computer counts.
    await fixtureJson(page, "old-machines", "**/api/xmatrix/machine-daemons", {
      daemons: [{ ...pc, userId: "old-user" }, { ...pc, machineId: "machine:other" }],
    });
  }
  await page.goto("/app/personal-sspaceperso");
}

const pc = { id: "daemon-pc", userId: "e2e-user", name: "PC", machineId: "machine:pc",
  status: "online", connectedAt: E2E_NOW, lastSeenAt: E2E_NOW, metadata: {} };

test("first desktop add waits for this account's Machine before offering Codex, even before inventory arrives", async ({ page }) => {
  await openDesktopSetup(page);
  const enable = page.getByRole("button", { name: "Enable", exact: true });
  const bring = page.getByRole("button", { name: "Bring them in" });
  await expect(page.getByText("Codex", { exact: true }).first()).toBeVisible();
  await expect(enable).toBeDisabled();
  await expect(bring).toBeDisabled();
  await expect(page.getByText(/waiting for this computer to connect/i)).toBeVisible();
  await fixtureUnconfirmedAccess(page, "codex");
  await fixtureRule(page, { id: "registration", pattern: "**/api/xmatrix/spaces/*/agent-registrations/commands",
    method: "POST", responder: { kind: "static", status: 403,
      json: { code: "registration_creation_restricted", error: "registration_creation_restricted" } } });
  await fixtureJson(page, "pc-connected", "**/api/xmatrix/machine-daemons", { daemons: [pc] });
  await expect(enable).toBeEnabled();
  await expect(bring).toBeEnabled();
  await enable.click();
  await page.getByRole("button", { name: "Add with full access" }).click();
  await expect(page.getByRole("alert")).toContainText("Only Space owners and admins can add agents");
  expect(await fixtureRequestBodies(page, "registration")).toEqual([expect.objectContaining({
    action: "create", key: { spaceId: E2E_SPACE.id, machineId: pc.machineId, ownerUserId: pc.userId, harness: "codex" },
  })]);
});

test("reconnecting an already signed-in desktop picks up the new account's Machine without auto-adding", async ({ page }) => {
  await openDesktopSetup(page);
  const reconnect = page.getByRole("button", { name: "Reconnect this computer" });
  await expect(reconnect).toBeVisible();
  await fixtureJson(page, "exchange", "**/api/xmatrix/**/exchange-session", { token: "fixture", refreshToken: "refresh",
    user: { id: "e2e-user", email: "e2e@xmatrix.test" }, hubUrl: "https://hub.example.test", relayUrl: "wss://relay.example.test" });
  const machineId = "machine:new";
  await fixtureJson(page, "new-name", "**/api/xmatrix/machines/*/name", { machineId, name: "Office" });
  await fixtureJson(page, "new-owner", "**/api/xmatrix/machine-daemons", { daemons: [{ ...pc, machineId }] });
  const key = { spaceId: E2E_SPACE.id, ownerUserId: pc.userId, machineId, harness: "codex" };
  await fixtureJson(page, "add", "**/api/xmatrix/spaces/*/agent-registrations/commands", { version: 1 }, { method: "POST" });
  await fixtureUnconfirmedAccess(page, "codex");
  await reconnect.click();
  const bring = page.getByRole("button", { name: "Bring them in" });
  await expect(bring).toBeEnabled();
  expect(await fixtureRequestBodies(page, "add")).toEqual([]);
  await fixtureJson(page, "catalog", /\/api\/xmatrix\/spaces\/[^/]+\/agent-registrations(?:\?[^#]*)?$/u, {
    registrations: [{ key, displayName: "codex", state: "enabled", machineName: "Office", models: [] }], capabilities: [] });
  await bring.click();
  await page.getByRole("button", { name: "Add with full access" }).click();
  await expect(bring).toHaveCount(0);
  expect(await fixtureRequestBodies(page, "add")).toEqual([expect.objectContaining({ action: "create", key })]);
});

test("Windows refusing the background task says why and how to get past it, with its own words folded away", async ({ page }) => {
  await openDesktopSetup(page, { stage: "cli_install", detail: DENIED, exitCode: 1 });
  const card = page.getByRole("group", { name: "Windows didn't let xMatrix register its background service" });
  await expect(card).toContainText("Run as administrator", { timeout: 20_000 });
  await expect(card.getByText("PermissionDenied", { exact: false })).toBeHidden();
  await expect(card).toHaveCSS("border-radius", "10px");
  await expect(card).toHaveCSS("box-shadow", "none");
  await page.screenshot({ path: test.info().outputPath("desktop-setup-denied-after.png") });
  await card.getByText("Details", { exact: true }).click();
  await expect(card.getByText("PermissionDenied", { exact: false })).toBeVisible();
  await expect(card.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("a file an older xMatrix still holds says to quit it first", async ({ page }) => {
  await openDesktopSetup(page, { stage: "cli_install", detail: IN_USE, exitCode: 1 });
  const card = page.getByRole("group", { name: "An older xMatrix is still running and blocked the update" });
  await expect(card).toContainText("Task Manager", { timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath("desktop-setup-in-use-after.png") });
});

test("a failure with no known cause says what it means and keeps its own words", async ({ page }) => {
  await openDesktopSetup(page, { stage: "service_start", detail: "Command failed: schtasks /Run /TN xmatrix-daemon" });
  const card = page.getByRole("group", { name: "This computer didn't let xMatrix start its background service, so agents can't start here yet." });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card.getByRole("button", { name: "Try again" })).toBeVisible();
});

test.describe("for a Chinese reader", () => {
  test.use({ locale: "zh-CN" });
  test("a file an older xMatrix still holds is explained in Chinese", async ({ page }) => {
    await openDesktopSetup(page, { stage: "cli_install", detail: IN_USE, exitCode: 1 });
    await expect(page.getByRole("group", { name: "旧版 xMatrix 还在运行，挡住了更新" }))
      .toContainText("任务管理器", { timeout: 20_000 });
    await page.screenshot({ path: test.info().outputPath("desktop-setup-in-use-after-zh.png") });
  });
});

test("an App signed in without a CLI session hands it one and starts its service, instead of showing a command", async ({ page }) => {
  // Production 11-08: the App was signed in, had no CLI and no CLI session,
  // reported the daemon "missing" and never asked for the session it needed.
  await page.addInitScript(({ now }) => {
    const nothing = async () => undefined;
    const context = { client: "darwin", platform: "darwin", version: "5.0.2", isPackaged: true, startUrl: "" };
    let daemon: Record<string, unknown> = { state: "missing", message: "xMatrix CLI was not found.", updatedAt: now };
    const calls: string[] = [];
    (window as unknown as Record<string, unknown>).desktopCalls = calls;
    (window as unknown as Record<string, unknown>).xmatrixDesktop = {
      client: context.client, platform: context.platform, getContext: async () => context,
      getDaemonStatus: async () => daemon,
      saveCliSession: async () => { calls.push("saveCliSession"); return { ok: true, updatedAt: now }; },
      startDaemon: async () => { calls.push("startDaemon"); daemon = { state: "running", pid: 42, updatedAt: now }; return daemon; },
      installCli: async () => ({ ok: true }),
      getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
      getSetupStatus: async () => ({ setupVersion: 1, completedAt: now }),
      checkCliInstalled: async () => ({ installed: false }), notify: async () => true,
      setBadge: nothing, setTitle: nothing, openExternal: nothing, openCliInstall: nothing, checkForUpdates: nothing,
      discoverAgentPresets: async () => [],
    };
  }, { now: E2E_NOW });
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [] });
  await fixtureJson(page, "cli-exchange", "**/api/xmatrix/**/exchange-session", { token: "cli-token", refreshToken: "cli-refresh",
    user: { id: "user-1", email: "person@example.test" }, hubUrl: "https://hub.example.test", relayUrl: "wss://relay.example.test" });
  await page.goto("/app/personal-sspaceperso");
  await expect.poll(() => page.evaluate(() => (window as unknown as { desktopCalls: string[] }).desktopCalls),
    { timeout: 20_000 }).toEqual(["saveCliSession", "startDaemon"]);
});
