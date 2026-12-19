const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  deriveDesktopSetupProgress,
  desktopSetupPollIntervalMs,
  inferDesktopDaemonPhase,
  supportsOwnerPreflight,
} = require("./desktop-setup-progress.ts");
const { ONBOARDING_COPY } = require("../../lib/onboarding-copy.ts");

const NOW = "2026-12-18T21:00:00.000Z";

function baseInput(overrides = {}) {
  return {
    userId: "user-1",
    desktopContext: {
      client: "desktop",
      platform: "win32",
      machineId: "machine-1",
      hostname: "Workstation",
      version: "5.1.26",
      isPackaged: true,
      startUrl: "https://xmatrix.page/app",
    },
    daemonStatus: null,
    bridgeSupportsDaemonStatus: true,
    canInstallCli: true,
    canStartDaemon: true,
    canReconnect: true,
    canRestart: true,
    sessionSync: { active: false, error: null },
    daemons: [],
    daemonsLoaded: true,
    connectDelayed: false,
    copy: ONBOARDING_COPY.en,
    locale: "en",
    ...overrides,
  };
}

function onlineDaemon(overrides = {}) {
  return {
    id: "daemon-1",
    userId: "user-1",
    name: "Workstation",
    machineId: "machine-1",
    machineName: "Workstation",
    email: "daniel@example.test",
    status: "online",
    connectedAt: NOW,
    lastSeenAt: NOW,
    metadata: {},
    ...overrides,
  };
}

test("inferDesktopDaemonPhase prefers explicit phase and infers legacy messages accurately", () => {
  assert.equal(inferDesktopDaemonPhase({ state: "starting", phase: "installing_cli", updatedAt: NOW }), "installing_cli");
  assert.equal(inferDesktopDaemonPhase({ state: "starting", message: "Checking for an existing xMatrix daemon...", updatedAt: NOW }), "checking_existing");
  assert.equal(inferDesktopDaemonPhase({ state: "starting", message: "Installing the xMatrix CLI from this App...", updatedAt: NOW }), "installing_cli");
  assert.equal(inferDesktopDaemonPhase({ state: "starting", message: "Starting xMatrix daemon through the Windows scheduled task...", updatedAt: NOW }), "starting_service");
  assert.equal(inferDesktopDaemonPhase({ state: "starting", message: "Starting xMatrix daemon from /usr/local/bin/xmatrix...", updatedAt: NOW }), "spawning_daemon");
  assert.equal(inferDesktopDaemonPhase({ state: "starting", message: "xMatrix daemon crashed; restarting daemon...", updatedAt: NOW }), "restarting");
  assert.equal(inferDesktopDaemonPhase({ state: "running", updatedAt: NOW }), "running");
});

test("first-session handoff activates sign_in step while CLI is missing and seed install is available", () => {
  const progress = deriveDesktopSetupProgress(baseInput({
    daemonStatus: { state: "missing", message: "xMatrix CLI was not found.", updatedAt: NOW },
  }));
  assert.deepEqual(progress.steps.map((s) => [s.id, s.state]), [
    ["sign_in", "active"],
    ["service", "pending"],
    ["connect", "pending"],
    ["scan", "pending"],
  ]);
  assert.match(progress.steps[0].detail, /Saving your sign-in/i);
  assert.equal(progress.shouldPollDaemons, true);
  assert.equal(progress.waitingForHubConnection, false);
});

test("installing CLI and starting OS service show exact localized sub-step details", () => {
  const installing = deriveDesktopSetupProgress(baseInput({
    daemonStatus: {
      state: "starting",
      phase: "installing_cli",
      message: "Installing the xMatrix CLI from this App...",
      updatedAt: NOW,
    },
    copy: ONBOARDING_COPY.zh,
    locale: "zh",
  }));
  assert.deepEqual(installing.steps.map((s) => [s.id, s.state]), [
    ["sign_in", "done"],
    ["service", "active"],
    ["connect", "pending"],
    ["scan", "pending"],
  ]);
  assert.match(installing.steps[1].detail, /安装 xMatrix CLI/);

  const windowsTask = deriveDesktopSetupProgress(baseInput({
    daemonStatus: {
      state: "starting",
      message: "Starting xMatrix daemon through the Windows scheduled task...",
      updatedAt: NOW,
    },
  }));
  assert.equal(windowsTask.steps[1].state, "active");
  assert.match(windowsTask.steps[1].detail, /Windows Scheduled Task/);
});

test("running daemon moves to connect step, and delayed connection offers reconnect and check again", () => {
  const connecting = deriveDesktopSetupProgress(baseInput({
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
  }));
  assert.deepEqual(connecting.steps.map((s) => [s.id, s.state]), [
    ["sign_in", "done"],
    ["service", "done"],
    ["connect", "active"],
    ["scan", "pending"],
  ]);
  assert.match(connecting.steps[2].detail, /Workstation/);
  assert.equal(connecting.steps[2].actions, undefined);
  assert.equal(connecting.waitingForHubConnection, true);
  assert.equal(connecting.shouldPollDaemons, true);

  const delayed = deriveDesktopSetupProgress(baseInput({
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
    connectDelayed: true,
  }));
  assert.deepEqual(delayed.steps[2].actions, ["reconnect", "check_again"]);
  assert.match(delayed.steps[2].detail, /still waiting for Workstation/i);
});

test("online machine without harness inventory activates scan step; empty inventory marks noAgentsMachineName", () => {
  const scanning = deriveDesktopSetupProgress(baseInput({
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
    daemons: [onlineDaemon({ metadata: {} })],
  }));
  assert.deepEqual(scanning.steps.map((s) => [s.id, s.state]), [
    ["sign_in", "done"],
    ["service", "done"],
    ["connect", "done"],
    ["scan", "active"],
  ]);
  assert.match(scanning.steps[3].detail, /Connected as Workstation\. Scanning for installed agents/);
  assert.equal(scanning.inventoryReady, false);
  assert.equal(scanning.noAgentsMachineName, null);
  assert.equal(scanning.shouldPollDaemons, true);

  const emptyInventory = deriveDesktopSetupProgress(baseInput({
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
    daemons: [onlineDaemon({
      metadata: { harnesses: { schemaVersion: 1, capturedAt: NOW, items: [{ id: "claude", installed: false, probeStatus: "missing" }] } },
    })],
  }));
  assert.deepEqual(emptyInventory.steps.map((s) => [s.id, s.state]), [
    ["sign_in", "done"],
    ["service", "done"],
    ["connect", "done"],
    ["scan", "done"],
  ]);
  assert.equal(emptyInventory.inventoryReady, true);
  assert.equal(emptyInventory.noAgentsMachineName, "Workstation");
  assert.equal(emptyInventory.shouldPollDaemons, false);
});

test("another account's online machine does not satisfy this user's connect step", () => {
  const progress = deriveDesktopSetupProgress(baseInput({
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
    daemons: [onlineDaemon({ userId: "other-user" }), onlineDaemon({ machineId: "other-machine" })],
  }));
  assert.equal(progress.steps[2].state, "active");
  assert.equal(progress.inventoryReady, false);
});

test("owner-busy blocks sign_in and pauses polling with switch_and_restart and check_again actions", () => {
  const progress = deriveDesktopSetupProgress(baseInput({
    desktopContext: {
      client: "desktop",
      platform: "darwin",
      machineId: "machine-1",
      hostname: "MacBook",
      version: "5.1.26",
      isPackaged: true,
      startUrl: "https://xmatrix.page/app",
      sessionHandoff: { userId: "user-1", daemon: "owner-busy", activeRuns: 2, updatedAt: NOW },
    },
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
  }));
  assert.deepEqual(progress.steps.map((s) => [s.id, s.state]), [
    ["sign_in", "blocked"],
    ["service", "pending"],
    ["connect", "pending"],
    ["scan", "pending"],
  ]);
  assert.equal(progress.ownerBusy, true);
  assert.equal(progress.ownerBusyActiveRuns, 2);
  assert.equal(progress.shouldProbeSessionHandoff, false);
  assert.deepEqual(progress.steps[0].actions, ["switch_and_restart", "check_again"]);
  assert.equal(progress.shouldPollDaemons, false);
});

test("running daemon without a matching Hub machine or handoff requests one safe session handoff probe", () => {
  const running = baseInput({ daemonStatus: { state: "running", pid: 42, updatedAt: NOW } });
  assert.equal(deriveDesktopSetupProgress(running).shouldProbeSessionHandoff, false);
  assert.equal(deriveDesktopSetupProgress({ ...running, desktopContext: null }).shouldProbeSessionHandoff, false);
  assert.equal(supportsOwnerPreflight("xmatrix 5.1.29-beta.52"), false);
  assert.equal(supportsOwnerPreflight("unknown"), false);
  assert.equal(supportsOwnerPreflight("xmatrix 5.1.29-beta.60"), true);
  const desktopContext = { ...running.desktopContext, version: "5.1.29-beta.60" };
  const afterRelaunch = deriveDesktopSetupProgress({ ...running, desktopContext });
  assert.equal(afterRelaunch.ownerBusy, false);
  assert.equal(afterRelaunch.shouldProbeSessionHandoff, true);

  const alreadyOnline = deriveDesktopSetupProgress(baseInput({
    desktopContext,
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
    daemons: [onlineDaemon()],
  }));
  assert.equal(alreadyOnline.shouldProbeSessionHandoff, false);

  const alreadySwitching = deriveDesktopSetupProgress(baseInput({
    desktopContext: {
      client: "desktop",
      platform: "darwin",
      machineId: "machine-1",
      hostname: "MacBook",
      version: "5.1.29-beta.60",
      isPackaged: true,
      startUrl: "https://xmatrix.page/app",
      sessionHandoff: { userId: "user-1", daemon: "restarting", updatedAt: NOW },
    },
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
  }));
  assert.equal(alreadySwitching.shouldProbeSessionHandoff, false);
});

test("daemon startup failure surfaces known problem title, detail, exitCode, and retry action without polling", () => {
  const progress = deriveDesktopSetupProgress(baseInput({
    daemonStatus: {
      state: "error",
      message: "install failed",
      failure: {
        stage: "cli_install",
        exitCode: 1,
        detail: "error: Registering Scheduled Task xmatrix-daemon failed: Register-ScheduledTask : Access is denied.",
      },
      updatedAt: NOW,
    },
  }));
  assert.equal(progress.steps[1].state, "error");
  assert.match(progress.steps[1].detail, /Windows didn't let xMatrix register its background service/i);
  assert.equal(progress.steps[1].exitCode, 1);
  assert.match(progress.steps[1].failureDetail, /Access is denied/);
  assert.deepEqual(progress.steps[1].actions, ["start_daemon"]);
  assert.equal(progress.shouldPollDaemons, false);
});

test("minimal desktop bridges without getDaemonStatus omit unobservable local steps", () => {
  const progress = deriveDesktopSetupProgress(baseInput({
    bridgeSupportsDaemonStatus: false,
    canInstallCli: false,
    canStartDaemon: false,
    canReconnect: false,
    canRestart: false,
  }));
  assert.deepEqual(progress.steps.map((s) => [s.id, s.state]), [
    ["connect", "active"],
    ["scan", "pending"],
  ]);
});

test("desktopSetupPollIntervalMs backs off smoothly over time", () => {
  assert.equal(desktopSetupPollIntervalMs(0), 2_000);
  assert.equal(desktopSetupPollIntervalMs(59_999), 2_000);
  assert.equal(desktopSetupPollIntervalMs(60_000), 5_000);
  assert.equal(desktopSetupPollIntervalMs(5 * 60_000), 15_000);
});

test("setup matrix requires a current online Machine for progress and offers recovery after a stalled switch", () => {
  let cases = 0;
  for (const match of ["local", "otherOwner", "otherComputer", "missing"]) {
    for (const status of ["online", "offline"]) {
      for (const inventory of ["absent", "empty", "installed"]) {
        for (const daemon of [undefined, "owner-busy", "restarting", "already-current"]) {
          for (const delayed of [false, true]) {
            const label = [match, status, inventory, daemon, delayed].join("/");
            const input = baseInput({ daemonStatus: { state: "running", updatedAt: NOW }, connectDelayed: delayed });
            if (daemon) input.desktopContext.sessionHandoff = { userId: input.userId, daemon, activeRuns: 2, updatedAt: NOW };
            if (match !== "missing") input.daemons = [onlineDaemon({
              userId: match === "otherOwner" ? "someone" : input.userId,
              machineId: match === "otherComputer" ? "server" : input.desktopContext.machineId,
              status,
              metadata: inventory === "absent" ? {} : { harnesses: { schemaVersion: 1, capturedAt: NOW,
                items: [{ id: "codex", installed: inventory === "installed", version: inventory === "installed" ? "1.0" : undefined, probeStatus: inventory === "installed" ? "ok" : "missing" }] } },
            })];
            const progress = deriveDesktopSetupProgress(input);
            const online = match === "local" && status === "online";
            assert.equal(progress.steps.find(s => s.id === "connect").state === "done", online, label);
            assert.equal(progress.inventoryReady, online && inventory !== "absent", label);
            assert.equal(Boolean(progress.noAgentsMachineName), online && inventory === "empty", label);
            const actions = progress.steps.flatMap(s => s.actions ?? []);
            assert.equal(actions.includes("switch_and_restart"), !online && daemon === "owner-busy", label);
            if (!online && delayed) assert.ok(actions.includes("check_again"), label);
            if (!online && daemon === "restarting") assert.equal(progress.waitingForHubConnection, true, label);
            cases++;
          }
        }
      }
    }
  }
  assert.equal(cases, 192);
});
