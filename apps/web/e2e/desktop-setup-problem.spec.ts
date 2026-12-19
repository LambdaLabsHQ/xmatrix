import type { AgentPreset, DesktopLauncherProbeAttempt } from "@xmatrix/protocol";
import { expect, test } from "./fixtures";
import { E2E_DESKTOP_CONTEXT, E2E_NOW, E2E_SPACE, fixtureJson, fixtureRequestBodies, fixtureRequests, fixtureRule, fixtureUnconfirmedAccess, openWorkspaceWithStubs } from "./workspace-fixtures";

test.use(E2E_DESKTOP_CONTEXT);

/* Lines users' Windows machines reported when the App could not start its
   background service (redacted on the machine, as the App sends them). */
const DENIED = "error: Registering Scheduled Task xmatrix-daemon failed: Register-ScheduledTask : Access is denied.\n" +
  "At ~\\AppData\\Local\\Temp\\….ps1:38 char:3\n+   Register-ScheduledTask `\n+   ~~~~~~~~~~~~~~~~~~~~~~~~\n" +
  "+ CategoryInfo          : PermissionDenied: (PS_ScheduledTask:Root/Microsoft/...S_ScheduledTask) [Register-ScheduledTask], CimException";
const IN_USE = "error: 另一个程序正在使用此文件，进程无法访问。 (os error 32)";

async function openDesktopSetup(page: Parameters<typeof openWorkspaceWithStubs>[0], failure?: { stage: string; detail: string; exitCode?: number }, longList = false) {
  await page.addInitScript(({ now, failure, longList }) => {
    const calls: string[] = [];
    (window as unknown as { desktopActions: string[] }).desktopActions = calls;
    const names = ["Grok Build", "Claude Code", "Copilot", "Kimi", "Cursor", "DeepSeek", "Gemini", "Qwen", "Codex"];
    const nothing = async () => undefined;
    const context = { client: "desktop", platform: longList ? "darwin" : "win32", version: "5.0.2", machineId: "machine:pc",
      hostname: "PC", isPackaged: true, startUrl: "" };
    const daemon = { state: failure ? "error" : "running", failure, updatedAt: now };
    const statusListeners = new Set<(status: typeof daemon) => void>();
    async function start(action: string) {
      calls.push(action);
      // Electron reports starting while it looks for an existing Mac service.
      // Do not batch that notification with running in the same render.
      for (const notify of statusListeners) notify({ ...daemon, state: "starting" });
      if (document.body.hasAttribute("data-pause-desktop-start") && action === "start") {
        await new Promise<void>(resolve => window.addEventListener("finish-desktop-start", () => resolve(), { once: true }));
      } else {
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      }
      for (const notify of statusListeners) notify(daemon);
      return daemon;
    }
    (window as unknown as Record<string, unknown>).xmatrixDesktop = {
      client: context.client, platform: context.platform, getContext: async () => context,
      getDaemonStatus: async () => daemon, startDaemon: () => start("start"), restartDaemon: () => start("restart"),
      onDaemonStatus: (listener: (status: typeof daemon) => void) => {
        statusListeners.add(listener);
        return () => statusListeners.delete(listener);
      },
      saveCliSession: async () => {
        calls.push("save");
        context.machineId = "machine:new";
        return { ok: true, machineId: context.machineId, updatedAt: now };
      },
      getUpdateStatus: async () => ({ state: "disabled", enabled: false }),
      getSetupStatus: async () => ({ setupVersion: 1, completedAt: now }),
      checkCliInstalled: async () => ({ installed: true }), notify: async () => true,
      setBadge: nothing, setTitle: nothing, openExternal: nothing, openCliInstall: nothing, checkForUpdates: nothing,
      discoverAgentPresets: async () => (longList ? names : ["Codex"]).map(displayName => ({
        presetId: displayName.toLowerCase(), displayName, runtime: displayName.toLowerCase(),
        runtimeAvailable: true, configDirs: [], workspaces: displayName === "Codex" ? [] : [{}],
      })),
    };
  }, { now: E2E_NOW, failure, longList });
  await openWorkspaceWithStubs(page, { spaces: [E2E_SPACE], channels: [] });
  await fixtureJson(page, "machine-name", "**/api/xmatrix/machines/*/name", { machineId: "machine:pc", name: "PC" });
  if (!failure) {
    await fixtureJson(page, "exchange", "**/api/xmatrix/**/exchange-session", { token: "fixture", refreshToken: "refresh",
      user: { id: "e2e-user", email: "e2e@xmatrix.test" }, hubUrl: "https://hub.example.test", relayUrl: "wss://relay.example.test" });
    await fixtureJson(page, "rejoin", "**/api/xmatrix/machines/machine%3Apc/rejoin",
      { machineId: "machine:pc", rejoined: false }, { method: "POST" });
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
  await expect(enable).toHaveCount(0);
  await expect(bring).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reconnect this computer" })).toBeEnabled();
  await expect(page.getByText(/waiting for this computer to connect/i)).toBeVisible();
  await fixtureUnconfirmedAccess(page, "codex");
  await fixtureRule(page, { id: "registration", pattern: "**/api/xmatrix/spaces/*/agent-registrations/commands",
    method: "POST", responder: { kind: "static", status: 403,
      json: { code: "registration_creation_restricted", error: "registration_creation_restricted" } } });
  await fixtureJson(page, "pc-connected", "**/api/xmatrix/machine-daemons", { daemons: [pc] });
  await expect(enable).toBeEnabled();
  await expect(bring).toHaveCount(0);
  await enable.click();
  await page.getByRole("button", { name: "Add with full access" }).click();
  await expect(page.getByRole("alert")).toContainText("Only Space owners and admins can add agents");
  expect(await fixtureRequestBodies(page, "registration")).toEqual([expect.objectContaining({
    action: "create", key: { spaceId: E2E_SPACE.id, machineId: pc.machineId, ownerUserId: pc.userId, harness: "codex" },
  })]);
});

async function openDesktopWithNewLogin(page: Parameters<typeof openDesktopSetup>[0]) {
  await openDesktopSetup(page);
  const reconnect = page.getByRole("button", { name: "Reconnect this computer" });
  await expect(reconnect).toBeVisible();
  const machineId = "machine:new";
  await fixtureJson(page, "new-name", "**/api/xmatrix/machines/*/name", { machineId, name: "Office" });
  return { reconnect, machineId };
}

test("reconnecting an already signed-in desktop picks up the new account's Machine without auto-adding", async ({ page }) => {
  const { reconnect, machineId } = await openDesktopWithNewLogin(page);
  await fixtureJson(page, "new-owner", "**/api/xmatrix/machine-daemons", { daemons: [{ ...pc, machineId }] });
  const key = { spaceId: E2E_SPACE.id, ownerUserId: pc.userId, machineId, harness: "codex" };
  await fixtureJson(page, "add", "**/api/xmatrix/spaces/*/agent-registrations/commands", { version: 1 }, { method: "POST" });
  await fixtureUnconfirmedAccess(page, "codex");
  await reconnect.click();
  const enable = page.getByRole("button", { name: "Enable", exact: true });
  await expect(enable).toBeEnabled();
  await expect(page.getByText("Sign-in status unknown")).toBeVisible();
  expect(await fixtureRequestBodies(page, "add")).toEqual([]);
  await fixtureJson(page, "catalog", /\/api\/xmatrix\/spaces\/[^/]+\/agent-registrations(?:\?[^#]*)?$/u, {
    registrations: [{ key, displayName: "codex", state: "enabled", machineName: "Office", models: [] }], capabilities: [] });
  await enable.click();
  await page.getByRole("button", { name: "Add with full access" }).click();
  await expect(enable).toHaveCount(0);
  expect(await fixtureRequestBodies(page, "add")).toEqual([expect.objectContaining({ action: "create", key })]);
});

test("a removed Mac can rejoin once without replacing an unconfirmed session", async ({ page }) => {
  await openDesktopSetup(page, undefined, true);
  const reconnect = page.getByRole("button", { name: "Reconnect this computer" });
  await expect(reconnect).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Connect computer", exact: true })).toHaveCount(0);
  await expect(page.getByText(/earlier sign-in/)).toHaveCount(0);
  expect(await fixtureRequests(page, "rejoin")).toEqual([]);
  await fixtureJson(page, "removed", "**/api/xmatrix/machines/machine%3Apc/rejoin",
    { machineId: "machine:pc", rejoined: true }, { method: "POST" });
  await page.evaluate(() => {
    window.xmatrixDesktop!.saveCliSession = async () => { throw new Error("Could not confirm which account is running the background service."); };
  });
  await reconnect.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { desktopActions: string[] }).desktopActions)).toEqual(["restart"]);
  expect(await fixtureRequests(page, "removed")).toHaveLength(1);
  await fixtureJson(page, "ours", "**/api/xmatrix/machine-daemons", { daemons: [pc] });
  await expect(page.getByRole("button", { name: "Enable", exact: true })).toHaveCount(9);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("losing the Machine after a successful reconnect starts a fresh wait without offering a stale restart", async ({ page }) => {
  await page.clock.install();
  const { reconnect, machineId } = await openDesktopWithNewLogin(page);
  await reconnect.click();
  await expect(page.getByRole("button", { name: "Restart background service" })).toBeVisible();
  await fixtureJson(page, "new-owner", "**/api/xmatrix/machine-daemons", { daemons: [{ ...pc, machineId }] });
  await expect(page.getByRole("button", { name: "Enable", exact: true })).toBeEnabled();
  // A network reconnect refreshes a stale Machine directory in the same card.
  await fixtureJson(page, "missing", "**/api/xmatrix/machine-daemons", { daemons: [] });
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.clock.fastForward(16_000);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(reconnect).toBeEnabled();
  await expect(page.getByText(/waiting for this computer to connect/i)).toBeVisible();
  await expect(page.getByText(/choose reconnect this computer/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Restart background service" })).toHaveCount(0);
});

test("an unconnected desktop stops saying it is waiting and shows the next action without touching its service", async ({ page }) => {
  await openDesktopSetup(page);
  await expect(page.getByText(/waiting for this computer to connect/i)).toBeVisible();
  await expect(page.getByText(/choose reconnect this computer/i)).toBeVisible();
  await expect(page.getByText(/waiting for this computer to connect/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Manage machines" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restart background service" })).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { desktopActions: string[] }).desktopActions)).toEqual([]);
});

test("an older app names the signed-in Machine and only restarts after explicit confirmation", async ({ page }) => {
  await openDesktopSetup(page, undefined, true);
  const actions = () => page.evaluate(() => (window as unknown as { desktopActions: string[] }).desktopActions);
  const search = page.getByRole("searchbox", { name: "Find an agent" });
  const connect = page.getByRole("button", { name: "Reconnect this computer" });
  await expect(connect).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Connect computer", exact: true })).toHaveCount(0);
  await search.fill("coDeX");
  await expect(page.getByText("Codex", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bring them in" })).toHaveCount(0);
  const enable = page.getByRole("button", { name: "Enable", exact: true });
  await expect(enable).toHaveCount(0);
  const machineId = "machine:new";
  const route = "**/api/xmatrix/machines/*/name";
  await fixtureJson(page, "no-name", route, { machineId, name: null }, { method: "GET" });
  await fixtureJson(page, "name-pc", route, { machineId, name: "PC" }, { method: "POST" });
  await expect(connect).toBeEnabled();
  await page.evaluate(() => document.body.setAttribute("data-pause-desktop-start", ""));
  await connect.click();
  await expect.poll(actions).toEqual(["save", "save", "start"]);
  // Connection belongs to the computer, never to each candidate.
  await expect(page.getByText("Trying again…", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Trying again…" })).toBeDisabled();
  await expect(enable).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bring them in" })).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("finish-desktop-start")));
  expect(await fixtureRequestBodies(page, "name-pc")).toEqual([{ name: "PC" }]);
  const restart = page.getByRole("button", { name: "Restart background service" });
  await expect(restart).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/waiting for this computer to connect/i)).toHaveCount(0);
  await expect(enable).toHaveCount(0);
  page.once("dialog", dialog => dialog.dismiss());
  await restart.click();
  expect(await actions()).not.toContain("restart");
  await fixtureJson(page, "has-name", route, { machineId, name: "PC" }, { method: "GET" });
  page.once("dialog", dialog => dialog.accept());
  await restart.click();
  await expect.poll(actions).toEqual(["save", "save", "start", "save", "restart"]);
  await fixtureJson(page, "connected", "**/api/xmatrix/machine-daemons", { daemons: [{ ...pc, machineId }] });
  await expect(enable).toBeEnabled();
  await expect(restart).toHaveCount(0);
  expect(await fixtureRequestBodies(page, "name-pc")).toHaveLength(1);
  await search.fill("not installed");
  await expect(page.getByText(/No matching agent detected/)).toBeVisible();
  await page.getByRole("button", { name: "Scan again" }).click();
  await search.clear();
  await expect(page.getByRole("button", { name: "Enable", exact: true })).toHaveCount(9);
});

test("missing Codex shows its probe, and a changed login cannot name or restart the computer", async ({ page }) => {
  await openDesktopSetup(page, undefined, true);
  await page.evaluate(() => {
    const app = (window as unknown as { xmatrixDesktop: { discoverAgentPresets: () => Promise<{ presetId: string }[]> } }).xmatrixDesktop;
    const discover = app.discoverAgentPresets;
    app.discoverAgentPresets = async () => (await discover()).filter(row => row.presetId !== "codex");
  });
  await page.getByRole("searchbox", { name: "Find an agent" }).fill("codex");
  await page.getByRole("button", { name: "Scan again" }).click();
  await expect(page.getByText("codex --version", { exact: true })).toBeVisible();
  await fixtureJson(page, "other-login", "**/api/xmatrix/**/exchange-session", { token: "fixture", refreshToken: "refresh",
    user: { id: "different", email: "other@xmatrix.test" }, hubUrl: "https://hub.example.test", relayUrl: "wss://relay.example.test" });
  await page.getByRole("button", { name: "Reconnect this computer" }).click();
  await expect(page.getByRole("alert")).toContainText("Your account changed");
  expect(await page.evaluate(() => (window as unknown as { desktopActions: string[] }).desktopActions)).toEqual([]);
});

test("failed checks give the registered command, including subcommands, adapters and launcher aliases", async ({ page }) => {
  await openDesktopSetup(page);
  await page.evaluate(() => {
    const app = (window as unknown as { xmatrixDesktop: { discoverAgentPresets: unknown } }).xmatrixDesktop;
    app.discoverAgentPresets = async (presets: AgentPreset[]) => presets.filter(p => p.id !== "custom").map(preset => {
      const command = preset.management?.version?.command;
      const available = preset.id === "claude";
      return {
        presetId: preset.id, displayName: preset.displayName, runtime: preset.runtime,
        runtimeAvailable: available, configDirs: [], workspaces: [],
        runtimeProbes: [{ path: `~/.local/bin/${preset.id === "cursor" ? preset.runtime : command}`,
          status: available ? "ok" : "error", durationMs: 35 }],
      };
    });
  });
  const search = page.getByRole("searchbox");
  await search.fill("grok");
  await page.getByRole("button", { name: "Scan again" }).click();
  for (const [name, command] of [
    ["grok", "grok version"], ["pi-acp", "pi --version"], ["vibe-acp", "vibe --version"],
    ["autohand", "autohand --version"], ["amp-acp", "amp --version"], ["cursor", "cursor-agent --version"],
    ["cbc", "codebuddy --version"], ["dsh", "dsh --version"],
  ] as const) {
    await search.fill(name);
    await expect(page.getByText(command, { exact: true })).toBeVisible();
    await expect(page.getByText(/No matching agent detected/)).toHaveCount(0);
  }
  await search.fill("claude_code");
  await expect(page.getByRole("button", { name: "Reconnect this computer" })).toBeEnabled();
});

async function reportCodexScan(page: Parameters<typeof openDesktopSetup>[0],
  runtimeProbes: (DesktopLauncherProbeAttempt & { detail?: string })[], onlyCodex = false) {
  await page.evaluate(({ runtimeProbes, onlyCodex }) => {
    const app = (window as unknown as { xmatrixDesktop: { discoverAgentPresets: () => Promise<{ presetId: string }[]> } }).xmatrixDesktop;
    const previous = app.discoverAgentPresets;
    app.discoverAgentPresets = async () => (await previous()).filter(row => !onlyCodex || row.presetId === "codex")
      .map(row => row.presetId === "codex" ? { ...row, runtimeProbes, runtimeAvailable: runtimeProbes.some(probe => probe.status === "ok") } : row);
  }, { runtimeProbes, onlyCodex });
  await page.getByRole("button", { name: /^(Scan again|重新扫描)$/ }).click();
}
const timeout = { path: "/opt/homebrew/bin/codex", status: "timeout", durationMs: 15004 } as const;

async function findTimedOutCodex(page: Parameters<typeof openDesktopSetup>[0]) {
  await openDesktopSetup(page, undefined, true);
  const search = page.getByRole("searchbox", { name: "Find an agent" });
  await search.fill("codex");
  await reportCodexScan(page, [timeout, timeout]);
  return search;
}

test("a timed-out command stays visible and a successful fallback explains what changed", async ({ page }) => {
  const search = await findTimedOutCodex(page);
  await expect(page.getByText(/Codex.*timed out.*automatic retry.*macOS.*Scan again/i)).toBeVisible();
  await expect(page.getByText("No matching agent detected", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Connect computer", exact: true })).toHaveCount(0);
  await search.fill("grok");
  await expect(page.getByText(/Codex.*timed out/i)).toHaveCount(0);
  await search.fill("codex");
  await reportCodexScan(page, [timeout, { path: "~/.local/bin/codex", status: "ok", durationMs: 9 }]);
  await expect(page.getByText(/more than one copy of Codex/i)).toBeVisible();
  await expect(page.getByText(/another copy/i)).toBeHidden();
  await expect(page.getByRole("button", { name: "Reconnect this computer" })).toBeEnabled();
  await page.getByText("Codex scan details", { exact: true }).click();
  await expect(page.getByText(/another copy/i)).toBeVisible();
  await expect(page.getByText(timeout.path, { exact: true })).toBeVisible();
  await expect(page.getByText("~/.local/bin/codex", { exact: true })).toBeVisible();
  await expect(page.getByText(/15004 ms/)).toBeVisible();
});

test("local timeouts stay actionable until this Machine reports Codex installed", async ({ page }) => {
  const search = await findTimedOutCodex(page);
  const message = page.getByText(/Codex.*timed out.*automatic retry/i);
  await expect(message).toBeVisible();
  const report = (ids: string[]) => fixtureJson(page, "installed-" + ids.length, "**/api/xmatrix/machine-daemons",
    { daemons: [{ ...pc, metadata: { platform: "darwin", harnesses: { schemaVersion: 1, capturedAt: E2E_NOW,
      items: ids.map(id => ({ id, installed: true, version: "1.0.0", probeStatus: "ok", autoUpdate: "unknown" })) } } }] });
  await report(["claude"]);
  const installed = page.getByTestId("installed-harness-switches");
  await expect(installed).toBeAttached();
  await expect(message).toBeVisible();
  await expect(page.getByRole("button", { name: "Scan again" })).toBeEnabled();
  await report(["claude", "codex"]);
  await page.getByRole("button", { name: "Scan again" }).click();
  await expect(installed.getByRole("switch")).toBeEnabled();
  await expect(installed.getByRole("switch")).not.toBeChecked();
  await expect(message).toHaveCount(0);
  await expect(search).toHaveValue("codex");
});

test("a failed version check with no runnable candidates offers a rescan and keeps process output private", async ({ page }) => {
  await openDesktopSetup(page, undefined, true);
  await reportCodexScan(page, [{ ...timeout, status: "error", durationMs: 50, exitCode: 12, detail: "private process output" }], true);
  await expect(page.getByText(/Found Codex, but its version check failed/i)).toBeVisible();
  await expect(page.getByText(/No agent runtime found/i)).toHaveCount(0);
  await page.getByText("Codex scan details", { exact: true }).click();
  await expect(page.getByText(/exit code 12/i)).toBeVisible();
  await expect(page.getByText("private process output")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Scan again" })).toBeEnabled();
});

test("an automatic retry of the same file leaves the agent usable without a duplicate warning", async ({ page }) => {
  await openDesktopSetup(page);
  await reportCodexScan(page, [timeout, { ...timeout, status: "ok", durationMs: 11 }]);
  const details = page.getByText("Codex scan details", { exact: true });
  await expect(details).toBeVisible();
  await expect(page.getByText(/version check timed out/i)).toBeHidden();
  await expect(page.getByText(/more than one copy/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reconnect this computer" })).toBeEnabled();
  await details.click();
  await expect(page.getByText(/automatic retry succeeded/i)).toBeVisible();
  await expect(page.getByText(timeout.path, { exact: true })).toHaveCount(2);
  await expect(page.getByText(/macOS/)).toHaveCount(0);
});

test("one compatible older installation needs no advice, a duplicate or unsupported one does", async ({ page }) => {
  await openDesktopSetup(page, undefined, true);
  const older = { path: "~/.local/bin/codex", status: "ok", durationMs: 9, version: "0.177.3" } as const;
  const details = page.getByText("Codex scan details", { exact: true });
  await reportCodexScan(page, [{ ...older, version: "0.100.0" }]);
  await expect(page.getByText(/Codex CLI.*too old.*Update to the latest/i)).toBeVisible();
  await reportCodexScan(page, [older]);
  await expect(details).toHaveCount(0);
  await expect(page.getByText(/Update to the latest/i)).toHaveCount(0);
  await reportCodexScan(page, [older, { ...timeout, status: "not_probed", durationMs: 0 }]);
  await expect(page.getByText(/different copies.*removing the older one/i)).toBeVisible();
  await details.click();
  await expect(page.getByText(/Passed.*0.177.3/)).toBeVisible();
  await expect(page.getByText("Not checked", { exact: true })).toBeVisible();
  await expect(page.getByText(/timed out|Update to the latest/i)).toHaveCount(0);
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
  test("explains an unresolved timeout without assuming macOS on Windows", async ({ page }) => {
    await openDesktopSetup(page);
    const stalled = { ...timeout, path: "C:\\Tools\\codex.exe" };
    await reportCodexScan(page, [stalled, stalled]);
    await expect(page.getByText(/找到了 Codex.*15 秒.*初始化.*重新扫描/)).toBeVisible();
    await expect(page.getByText(/macOS|卸载旧版|建议升级/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "重新扫描" })).toBeEnabled();
  });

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
