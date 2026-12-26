"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();

const { AGENT_PRESETS } = require("@xmatrix/protocol");
const { ONBOARDING_COPY } = require("../../lib/onboarding-copy.ts");
const {
  connectStep,
  defaultInstallPlatform,
  setupInstallCommand,
  setupIntentNeeded,
  setupIntentPollIntervalMs,
  setupIntentReported,
  terminalInstallPlatform,
} = require("./connect-machine.ts");
const {
  deriveDesktopSetupProgress,
  desktopSetupPollIntervalMs,
  inferDesktopDaemonPhase,
  supportsOwnerPreflight,
} = require("./desktop-setup-progress.ts");
const { ownerHarnessLoginAccount } = require("./harness-login-account.ts");
const { resolveHarnessInstallTarget } = require("./harness-install-button.tsx");
const { deriveHarnessSignIn, uninstalledRegistrations } = require("./harness-sign-in.tsx");
const {
  harnessSpaceCreateCommand,
  harnessSpaceKey,
  harnessSpaceRegistration,
  harnessSpaceSwitch,
  harnessTurnsOnAfterInstall,
} = require("./harness-space-switch.ts");
const { installedHarnessCandidates } = require("./installed-harness-candidates.ts");
const {
  isLiveMachineDaemon,
  machineIdentityKeys,
  normalizedMachineKeys,
  preferredMachineDaemon,
} = require("./machine-daemon-presence.ts");
const { describeHarnessAction } = require("./machine-harness-action-status.ts");
const {
  harnessAutoUpdateSupported,
  harnessUpdateAvailable,
  machineHarnessState,
} = require("./machine-harness-state.ts");
const {
  MACHINE_LOAD_SERIES,
  formatLoadValue,
  machineLoadSegments,
  machineLoadSummary,
  niceCeiling,
  segmentPath,
} = require("./machine-load-history.ts");
const {
  formatBytes,
  machineBusyPercent,
  machineGlanceReadings,
  machineLoadReadings,
  meterTone,
} = require("./machine-load.ts");
const {
  machineLinkable,
  messageMachineIdentity,
  registrationMachineBusy,
  registrationMachineName,
} = require("./machine-name-presentation.ts");
const { machineHarnessLatencySummary, machineNetworkText } = require("./machine-network.ts");
const { machineOs } = require("./machine-os.ts");

test("connect-machine commands, step transitions, intent gating, and polling backoff", () => {
  const INTENT = "0123456789abcdef0123456789abcdef";
  const st = (over = {}) => ({
    intentId: INTENT,
    spaceId: "space-1",
    expiresAt: "2026-10-07T02:00:00.000Z",
    phase: "waiting",
    registeredHarnesses: [],
    ...over,
  });
  const connected = (harnesses, registeredHarnesses = []) => st({
    phase: "connected",
    terminal: { userCode: "WDJB-MJHT", hostname: "daniel-laptop" },
    machine: { machineId: "m-1", name: "Laptop", online: true, ...(harnesses ? { harnesses } : {}) },
    registeredHarnesses,
  });

  assert.equal(setupInstallCommand(INTENT, "unix"),
    `curl -fsSL https://xmatrix.page/install.sh | bash -s -- --connect ${INTENT}`);
  assert.equal(setupInstallCommand(INTENT, "windows"),
    `$env:XMATRIX_CONNECT='${INTENT}'; irm https://xmatrix.page/install.ps1 | iex`);
  assert.equal(defaultInstallPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "windows");
  assert.equal(defaultInstallPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)"), "unix");
  assert.equal(terminalInstallPlatform("windows-x86_64"), "windows");
  assert.equal(terminalInstallPlatform("macos-aarch64"), "unix");
  assert.equal(terminalInstallPlatform(undefined), undefined);

  assert.deepEqual(connectStep(st(), 10_000), { kind: "waiting", hint: "none" });
  assert.deepEqual(connectStep(st(), 60_000), { kind: "waiting", hint: "check-terminal" });
  assert.deepEqual(connectStep(st(), 4 * 60_000), { kind: "waiting", hint: "try-desktop" });
  const term = { userCode: "WDJB-MJHT", hostname: "daniel-laptop" };
  assert.deepEqual(connectStep(st({ phase: "approval", terminal: term }), 0),
    { kind: "approval", hostname: "daniel-laptop", userCode: "WDJB-MJHT" });
  assert.deepEqual(connectStep(st({ phase: "connecting", terminal: term }), 0),
    { kind: "connecting", hostname: "daniel-laptop" });
  assert.deepEqual(connectStep(connected(undefined), 0), { kind: "looking", machineName: "Laptop" });
  const found = connectStep(connected([{ id: "claude", installed: true }, { id: "codex", installed: true },
    { id: "gemini", installed: false }],
    ["claude"]),
    0);
  assert.deepEqual(found.harnesses.map((h) => h.id), ["claude", "codex"]);
  assert.deepEqual(connectStep(connected([{ id: "gemini", installed: false }]), 0),
    { kind: "none-installed", machineName: "Laptop" });

  const baseNeed = {
    another: false, phone: false, appFirst: false, platformReady: true,
    catalogSettled: true, daemonsSettled: true, hasEnabledAgents: false, hasInstalledCandidates: false,
  };
  assert.equal(setupIntentNeeded(baseNeed), true);
  assert.equal(setupIntentNeeded({ ...baseNeed, phone: true }), false);
  assert.equal(setupIntentNeeded({ ...baseNeed, appFirst: true }), false);
  assert.equal(setupIntentNeeded({ ...baseNeed, another: true, appFirst: true, hasEnabledAgents: true }), true);
  assert.equal(setupIntentNeeded({ ...baseNeed, another: true, phone: true }), false);

  assert.equal(setupIntentPollIntervalMs(undefined, 0), 2_000);
  assert.equal(setupIntentPollIntervalMs(st(), 2 * 60_000), 5_000);
  assert.equal(setupIntentPollIntervalMs(st(), 10 * 60_000), 15_000);
  assert.equal(setupIntentPollIntervalMs(st({ phase: "approval", terminal: term }), 20 * 60_000), 2_000);
  assert.equal(setupIntentReported(connected([{ id: "claude", installed: true }])), true);
  assert.equal(setupIntentPollIntervalMs(connected([{ id: "claude", installed: true }]), 1_000), false);
});

test("desktop-setup-progress phase inference, localized steps, error recovery, and exhaustive matrix", () => {
  const NOW = "2026-12-18T21:00:00.000Z";
  const baseInput = (over = {}) => ({
    userId: "user-1",
    desktopContext: {
      client: "desktop", platform: "win32", machineId: "machine-1", hostname: "Workstation",
      version: "5.1.26", isPackaged: true, startUrl: "https://xmatrix.page/app",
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
    ...over,
  });
  const daemon = (over = {}) => ({
    id: "d1", userId: "user-1", name: "Workstation", machineId: "machine-1", machineName: "Workstation",
    email: "d@e.test", status: "online", connectedAt: NOW, lastSeenAt: NOW, metadata: {}, ...over,
  });

  for (const [st, exp] of [
    [{ state: "starting", phase: "installing_cli", updatedAt: NOW }, "installing_cli"],
    [{ state: "starting", message: "Checking for an existing xMatrix daemon...", updatedAt: NOW }, "checking_existing"],
    [{ state: "starting", message: "Installing the xMatrix CLI from this App...", updatedAt: NOW }, "installing_cli"],
    [{ state: "starting", message: "Starting xMatrix daemon through the Windows scheduled task...", updatedAt: NOW },
      "starting_service"],
    [{ state: "starting", message: "Starting xMatrix daemon from /usr/local/bin/xmatrix...", updatedAt: NOW },
      "spawning_daemon"],
    [{ state: "starting", message: "xMatrix daemon crashed; restarting daemon...", updatedAt: NOW }, "restarting"],
    [{ state: "running", updatedAt: NOW }, "running"],
  ]) {
    assert.equal(inferDesktopDaemonPhase(st), exp);
  }

  const missingCli = deriveDesktopSetupProgress(baseInput({ daemonStatus: { state: "missing", message: "missing",
    updatedAt: NOW } }));
  assert.equal(missingCli.steps[0].state, "active");
  const installingZh = deriveDesktopSetupProgress(baseInput({
    daemonStatus: { state: "starting", phase: "installing_cli", message: "Installing...", updatedAt: NOW },
    copy: ONBOARDING_COPY.zh,
    locale: "zh",
  }));
  assert.match(installingZh.steps[1].detail, /安装 xMatrix CLI/);

  const errStep = deriveDesktopSetupProgress(baseInput({
    daemonStatus: {
      state: "error",
      message: "fail",
      failure: { stage: "cli_install", exitCode: 1, detail: "Register-ScheduledTask : Access is denied." },
      updatedAt: NOW,
    },
  }));
  assert.equal(errStep.steps[1].state, "error");
  assert.equal(errStep.steps[1].exitCode, 1);
  assert.deepEqual(errStep.steps[1].actions, ["start_daemon"]);
  assert.equal(errStep.shouldPollDaemons, false);

  const minimal = deriveDesktopSetupProgress(baseInput({ bridgeSupportsDaemonStatus: false, canInstallCli: false,
    canStartDaemon: false }));
  assert.deepEqual(minimal.steps.map((s) => s.id), ["connect", "scan"]);

  assert.equal(supportsOwnerPreflight("xmatrix 5.1.29-beta.52"), false);
  assert.equal(supportsOwnerPreflight("xmatrix 5.1.29-beta.60"), true);
  assert.equal(deriveDesktopSetupProgress(baseInput({
    desktopContext: { ...baseInput().desktopContext, version: "5.1.29-beta.60" },
    daemonStatus: { state: "running", pid: 42, updatedAt: NOW },
  })).shouldProbeSessionHandoff, true);
  assert.deepEqual([0, 59_999, 60_000, 300_000].map(desktopSetupPollIntervalMs), [2_000, 2_000, 5_000, 15_000]);

  let checked = 0;
  for (const match of ["local", "otherOwner", "otherComputer", "missing"]) {
    for (const status of ["online", "offline"]) {
      for (const inv of ["absent", "empty", "installed"]) {
        for (const hDaemon of [undefined, "owner-busy", "restarting", "already-current"]) {
          for (const delayed of [false, true]) {
            const input = baseInput({ daemonStatus: { state: "running", updatedAt: NOW }, connectDelayed: delayed });
            if (hDaemon) input.desktopContext.sessionHandoff = { userId: input.userId, daemon: hDaemon, activeRuns: 2,
              updatedAt: NOW };
            if (match !== "missing") {
              input.daemons = [daemon({
                userId: match === "otherOwner" ? "someone" : input.userId,
                machineId: match === "otherComputer" ? "server" : "machine-1",
                status,
                metadata: inv === "absent" ? {} : {
                  harnesses: {
                    schemaVersion: 1,
                    capturedAt: NOW,
                    items: [{
                      id: "codex",
                      installed: inv === "installed",
                      version: inv === "installed" ? "1.0" : undefined,
                      probeStatus: inv === "installed" ? "ok" : "missing",
                    }],
                  },
                },
              })];
            }
            const p = deriveDesktopSetupProgress(input);
            const online = match === "local" && status === "online";
            assert.equal(p.steps.find((s) => s.id === "connect").state === "done", online);
            assert.equal(p.inventoryReady, online && inv !== "absent");
            assert.equal(Boolean(p.noAgentsMachineName), online && inv === "empty");
            const actions = p.steps.flatMap((s) => s.actions ?? []);
            assert.equal(actions.includes("switch_and_restart"), !online && hDaemon === "owner-busy");
            checked += 1;
          }
        }
      }
    }
  }
  assert.equal(checked, 192);
});

test("harness login account, sign-in state machine, space switch, and installed candidates", () => {
  const onlineDaemon = {
    id: "d1", name: "Laptop", userId: "user-1", machineId: "m1", status: "online",
    metadata: {
      harnesses: {
        schemaVersion: 1,
        capturedAt: "2026-12-03T12:00:00Z",
        items: [
          { id: "codex", installed: true, version: "0.173.0", probeStatus: "ok", login: "signed_in",
            loginAccount: "owner@example.com" },
          { id: "claude", installed: true, version: "2.1.3", probeStatus: "ok", login: "signed_out",
            loginAccount: "stale@example.com" },
          { id: "opencode", installed: false, probeStatus: "unsupported" },
        ],
      },
    },
  };
  const offlineDaemon = { ...onlineDaemon, status: "offline",
    metadata: { harnesses: { schemaVersion: 1, capturedAt: "2026-12-03T11:00:00Z",
      items: [{ id: "codex", installed: true, probeStatus: "ok", login: "signed_in",
        loginAccount: "old@example.com" }] } } };
  assert.equal(ownerHarnessLoginAccount([offlineDaemon, onlineDaemon], "m1", "codex", "user-1"), "owner@example.com");
  assert.equal(ownerHarnessLoginAccount([onlineDaemon], "m1", "claude", "user-1"), undefined);
  assert.equal(ownerHarnessLoginAccount([onlineDaemon], "m1", "codex", "user-2"), undefined);

  // deriveHarnessSignIn transitions
  const op = (step) => ({ controlId: `ctrl-${step}`, step, startedAt: 1_000 });
  const st = (id, state, extra = {}) => ({ controlId: id, status: state, ...extra });
  const startOp = op("start");
  const finishOp = op("finish");
  const cancelOp = op("cancel");
  const logoutOp = op("logout");
  const promptLogin = { state: "awaiting_user", flow: "device_code", verificationUri: "https://auth.example",
    userCode: "ABCD-1234" };
  const startPrompt = st("ctrl-start", "succeeded", { result: { login: promptLogin } });
  assert.equal(deriveHarnessSignIn({}, undefined, undefined, undefined, null).signedIn, false);
  assert.equal(deriveHarnessSignIn({ start: startOp }, st("ctrl-start", "running"), undefined, undefined,
    null).activeOp,
    startOp);
  assert.equal(deriveHarnessSignIn({ start: startOp }, startPrompt, undefined, undefined, null).prompt, promptLogin);
  const badCode = deriveHarnessSignIn({ start: startOp, finish: finishOp }, startPrompt,
    st("ctrl-finish", "failed", { error: "Bad code", result: { login: promptLogin } }), undefined, null);
  assert.equal(badCode.notice.error, true);
  assert.equal(badCode.terminalControlId, null);
  const done = deriveHarnessSignIn({ start: startOp, finish: finishOp }, startPrompt,
    st("ctrl-finish", "succeeded", { result: { login: { state: "signed_in" } } }), undefined, null);
  assert.equal(done.signedIn, true);
  assert.equal(done.terminalControlId, "ctrl-finish");
  assert.equal(deriveHarnessSignIn({ start: startOp, cancel: cancelOp }, st("ctrl-start", "queued"), undefined,
    st("ctrl-cancel", "succeeded", { result: { login: { state: "cancelled" } } }), null).activeOp,
    null);
  assert.equal(deriveHarnessSignIn({}, undefined, undefined, undefined, new Error("boom")).notice.error, true);
  assert.equal(deriveHarnessSignIn({ logout: logoutOp }, undefined, undefined, undefined, null,
    st("ctrl-logout", "running")).activeOp,
    logoutOp);
  assert.equal(deriveHarnessSignIn({ logout: logoutOp }, undefined, undefined, undefined, null,
    st("ctrl-logout", "succeeded",
      { result: { item: { id: "claude", installed: true, probeStatus: "ok", login: "signed_out" } } })).notice.text,
    "Signed out.");
  assert.equal(deriveHarnessSignIn({ logout: logoutOp }, undefined, undefined, undefined, null,
    st("ctrl-logout", "succeeded",
      { result: { outputTail: "tail",
        item: { id: "claude", installed: true, probeStatus: "ok", login: "signed_in" } } })).notice.error,
    true);
  assert.equal(deriveHarnessSignIn({ logout: logoutOp }, undefined, undefined, undefined, null,
    st("ctrl-logout", "failed", { error: "Exit 1", result: { outputTail: "err" } })).notice.outputTail,
    "err");

  const unReg = { key: { spaceId: "s", ownerUserId: "user-1", machineId: "m1", harness: "opencode" },
    state: "enabled" };
  const okReg = { key: { spaceId: "s", ownerUserId: "user-1", machineId: "m1", harness: "codex" }, state: "enabled" };
  const unFound = uninstalledRegistrations([unReg, okReg], "user-1", [onlineDaemon]);
  assert.equal(unFound.get(unReg), "unsupported");
  assert.equal(unFound.has(okReg), false);

  // harness-space-switch & installed-harness-candidates
  const key = harnessSpaceKey("space", "owner", "m1", "codex");
  const reg = (o = {}) => ({ key, displayName: "codex", ownerName: "Ada", machineName: "Ws", version: 1,
    state: "enabled", models: [], routingReady: true, canManageOwnerGrant: true, canConfigureSpace: false,
      canRemoveFromSpace: false, ...o });
  const rOwn = reg();
  assert.equal(harnessSpaceRegistration([rOwn], key), rOwn);
  assert.deepEqual(harnessSpaceSwitch(undefined), { on: false, create: true, changes: [] });
  assert.deepEqual(harnessSpaceSwitch(reg({ state: "revoked" })), { on: false, create: true, changes: [] });
  assert.deepEqual(harnessSpaceSwitch(rOwn), { on: true, create: false, changes: ["space-disable"] });
  assert.deepEqual(harnessSpaceSwitch(reg({ state: "disabled" })),
    { on: false, create: false, changes: ["space-enable"] });
  assert.deepEqual(harnessSpaceSwitch(reg({ routingBlocker: "owner_environment_disabled", routingReady: false })),
    { on: false, create: false, changes: ["enable"] });
  assert.equal(harnessSpaceSwitch(reg({ state: "unshared" })), null);
  assert.equal(harnessSpaceCreateCommand(key,
    { id: "codex", runtime: "codex", defaultArgs: ["--x"], backend: "codex" }).action,
    "create");
  assert.equal(harnessTurnsOnAfterInstall(undefined, { action: "install", status: "succeeded", installed: true }),
    true);
  assert.equal(harnessTurnsOnAfterInstall(reg({ state: "disabled" }),
    { action: "install", status: "succeeded", installed: true }),
    false);
  assert.equal(harnessTurnsOnAfterInstall(undefined, { action: "update", status: "succeeded", installed: true }),
    false);

  const cands = installedHarnessCandidates("space", "user-1",
    [onlineDaemon, { ...onlineDaemon, id: "dup" }, { ...onlineDaemon, userId: "other" }], []);
  assert.deepEqual(cands.map((c) => c.preset.id), ["claude", "codex"]);
  assert.deepEqual(installedHarnessCandidates("space", "user-1", [{ ...onlineDaemon, metadata: {} }], []), []);
});

test("machine daemon presence, harness state/action status, load/history, name presentation, network, and OS", () => {
  // Daemon presence & OS
  assert.deepEqual(machineIdentityKeys({ machineId: "m:win", hostId: "Ws", hostName: "Ws" }), ["m:win"]);
  assert.deepEqual(machineIdentityKeys({ hostId: "Ws", hostName: "Ws" }), []);
  assert.deepEqual(normalizedMachineKeys(["Machine:A", "machine:a"]), ["Machine:A", "machine:a"]);
  const onlineD = { status: "online", machineId: "m:lin", lastSeenAt: "2026-09-01T00:00:00Z" };
  const enrolledD = { status: "enrolled", machineId: "m:win", lastSeenAt: "2026-09-07T01:59:30Z" };
  assert.equal(isLiveMachineDaemon(onlineD), true);
  assert.equal(isLiveMachineDaemon(enrolledD), false);
  assert.equal(preferredMachineDaemon(enrolledD, onlineD), onlineD);
  assert.deepEqual(["windows", "win32", "macos", "darwin", "linux", "freebsd", undefined].map(machineOs),
    ["windows", "windows", "macos", "macos", "linux", "unknown", "unknown"]);

  // Harness action status
  const baseAct = { controlId: "harness:0", presetId: "codex", action: "install",
    requestedAt: "2026-10-07T10:09:00.000Z" };
  const tAt = (mins) => Date.parse(baseAct.requestedAt) + mins * 60_000;
  const desc = (s, mins = 0) => describeHarnessAction(s, { displayName: "Codex", now: tAt(mins) });
  for (const s of ["queued", "running", "succeeded", "failed", "unsupported", "expired"]) {
    assert.doesNotMatch(desc({ ...baseAct, status: s }).text, new RegExp(`^${s}$`, "u"));
  }
  assert.equal(desc({ ...baseAct, status: "queued" }, 4).tone, "warning");
  assert.equal(desc({ ...baseAct, status: "succeeded",
    result: { presetId: "codex", action: "install", status: "succeeded",
      item: { id: "codex", installed: false, probeStatus: "missing" } } }).tone,
    "warning");
  assert.deepEqual(desc({ ...baseAct, status: "succeeded",
    result: { presetId: "codex", action: "install", status: "succeeded",
      item: { id: "codex", installed: true, probeStatus: "ok", version: "1.0.0" } } }),
    { text: "Done", tone: "done" });
  assert.match(desc({ ...baseAct, action: "uninstall", status: "succeeded",
    result: { presetId: "codex", action: "uninstall", status: "succeeded",
      item: { id: "codex", installed: true, probeStatus: "ok" } } }).text,
    /still found/u);

  // Machine harness state
  const inv = { schemaVersion: 1, capturedAt: "2026-10-01T08:00:00Z",
    items: [{ id: "codex", installed: true, probeStatus: "ok", version: "1.2.3", latestVersion: "1.3.0",
      autoUpdate: "enabled" }] };
  const dm = { id: "d", userId: "u1", machineId: "m1", status: "online",
    metadata: { platform: "windows", capabilities: ["machine_harness_action_v1"], harnesses: inv } };
  const hState = machineHarnessState(dm, "u1");
  assert.equal(hState.canManage, true);
  assert.equal(hState.recipePlatform, "windows");
  assert.equal(hState.cursorUpdateReady, false);
  assert.equal(machineHarnessState({ ...dm,
    metadata: { ...dm.metadata, capabilities: ["machine_harness_action_v1", "machine_harness_cursor_launcher_v1"] } },
    "u1").cursorUpdateReady,
    true);
  assert.equal(machineHarnessState({ ...dm, unansweredSince: "2026-10-07T10:09:00Z" }, "u1").responding, false);
  assert.equal(harnessUpdateAvailable("1.2.3", "1.3.0"), true);
  assert.equal(harnessUpdateAvailable("2.0.0", "1.9.0"), false);
  assert.equal(harnessAutoUpdateSupported(AGENT_PRESETS.find((p) => p.id === "claude")), true);
  assert.equal(harnessAutoUpdateSupported(AGENT_PRESETS.find((p) => p.id === "deepseek")), true);
  assert.equal(harnessAutoUpdateSupported(AGENT_PRESETS.find((p) => p.id === "cursor")), true);
  assert.equal(harnessAutoUpdateSupported(AGENT_PRESETS.find((p) => p.id === "trae")), true);
  assert.equal(harnessAutoUpdateSupported(AGENT_PRESETS.find((p) => p.id === "amp")), false);
  assert.equal(harnessAutoUpdateSupported(AGENT_PRESETS.find((p) => p.id === "custom")), false);

  // Machine load & history
  const GIB = 1024 ** 3;
  assert.deepEqual(machineLoadReadings(undefined), []);
  const reads = machineLoadReadings({
    observedAt: "2026-09-25T00:00:00Z", cpuLogicalCount: 4, cpuUsagePercent: 37.4, loadAverage: [2, 1.5, 0.25],
    memoryTotalBytes: 16 * GIB, memoryAvailableBytes: 4 * GIB, swapTotalBytes: 2 * GIB, swapFreeBytes: 2 * GIB,
    diskTotalBytes: 100 * GIB, diskAvailableBytes: 5 * GIB,
  });
  assert.deepEqual(reads.map((r) => r.key), ["cpu", "load", "memory", "swap", "disk"]);
  assert.equal(machineBusyPercent(reads), 75);
  assert.deepEqual(machineGlanceReadings(reads).map((g) => `${g.label} ${g.percent}`), ["CPU 37", "Mem 75", "Disk 95"]);
  assert.equal(formatBytes(1.5 * GIB), "1.5 GiB");
  assert.deepEqual([0, 70, 90].map(meterTone), ["green", "yellow", "red"]);

  const [cpuSeries, , , loadSeries] = MACHINE_LOAD_SERIES;
  const hist = (pts, res = "minute") => ({
    machineId: "m:a", range: "1h", resolution: res, from: "2026-10-07T12:00:00Z", to: "2026-10-07T13:00:00Z",
    points: pts.map(([m, v,
      lv = null]) => ({ at: new Date(Date.parse("2026-10-07T12:00:00Z") + m * 60_000).toISOString(), cpuPercent: v,
        memoryPercent: null, diskPercent: null, loadAverage1m: lv })),
  });
  const segs = machineLoadSegments(hist([[0, 10], [1, 20], [2, null], [3, 40], [30, 60]]), cpuSeries, 600,
    100).segments;
  assert.deepEqual(segs.map((s) => s.map((p) => p.index)), [[0, 1], [3], [4]]);
  assert.equal(segmentPath(segs[0]), "M0.0,90.0L10.0,80.0");
  assert.deepEqual([niceCeiling(0), niceCeiling(0.07), niceCeiling(12)], [1, 0.1, 20]);
  const hourly = hist([[0, 30], [60, 50]], "hour");
  hourly.points[0].cpuPercentMax = 95;
  assert.deepEqual(machineLoadSummary(hourly, cpuSeries), { latest: 50, min: 30, max: 95 });
  assert.deepEqual([formatLoadValue(cpuSeries, 41.6), formatLoadValue(loadSeries, 1.234),
    formatLoadValue(cpuSeries, null)],
    ["42%", "1.23", "—"]);

  // Machine name presentation & network
  const row = (o, m, n, inst) => ({
    key: { spaceId: "s", ownerUserId: o, machineId: m, harness: "grok" }, machineName: n,
    ...(inst ? { live: { machine: { online: true,
      resources: { observedAt: "2026-09-25T00:00:00Z", cpuUsagePercent: 40, memoryTotalBytes: 100,
        memoryAvailableBytes: 40, diskTotalBytes: 100, diskAvailableBytes: 5 } },
      running: [{ instanceId: inst, channelId: "c", channelInstanceId: "1" }] } } : {}),
  });
  const rows = [row("u1", "m:grok", "Grok Box", "c:1"), row("u2", "m:grok", "Other")];
  assert.equal(registrationMachineName(rows, "m:grok", "u1"), "Grok Box");
  assert.equal(registrationMachineName(rows, "m:grok"), undefined);
  assert.deepEqual(messageMachineIdentity([rows[0]], { senderInstanceId: "c:1" }),
    { machineId: "m:grok", ownerUserId: "u1" });
  assert.deepEqual(messageMachineIdentity(rows,
    { senderMachineId: "m:grok", senderMachineOwnerUserId: "u1", senderInstanceId: "c:1" }),
    { machineId: "m:grok", ownerUserId: "u1" });
  assert.equal(registrationMachineBusy(rows, "m:grok", "u1").percent, 60);
  assert.equal(machineLinkable([{ machineId: "m:grok", ownerUserId: "u1" }],
    { machineId: "m:grok", ownerUserId: "u1" }),
    true);
  assert.equal(machineLinkable([{ machineId: "m:grok", ownerUserId: "u1" }],
    { machineId: "m:grok", ownerUserId: "u2" }),
    false);

  assert.equal(machineNetworkText(undefined), "network unmeasured");
  const net = {
    attempts: 10, failures: 2, latencyMedianMs: 10, latencyP95Ms: 40, jitterMs: 8, stale: true,
    packetLoss: { sent: 20, received: 19 }, download: { mbps: 120, shortSample: true },
    hub: { attempts: 6, failures: 0, latencyMedianMs: 360, latencyP95Ms: 420 },
    harnesses: { claude: { attempts: 6, failures: 1, latencyMedianMs: 45, latencyP95Ms: 80 },
      codex: { attempts: 6, failures: 6 } },
  };
  assert.match(machineNetworkText(net), /^stale · Hub HTTPS p50\/p95 360 ms\/420 ms/);
  const netClean = {
    attempts: 10, failures: 0, latencyMedianMs: 47,
    hub: { attempts: 6, failures: 0, latencyMedianMs: 249, latencyP95Ms: 275 },
    harnesses: { claude: { attempts: 6, failures: 0, latencyMedianMs: 45, latencyP95Ms: 80 },
      codex: { attempts: 6, failures: 6 } },
  };
  assert.deepEqual(machineHarnessLatencySummary({ ...netClean, stale: true }, "claude"),
    { label: "stale · 45ms", stale: true, failed: false });
  assert.deepEqual(machineHarnessLatencySummary(netClean, "codex"),
    { label: "API failed", stale: false, failed: true });
  assert.equal(machineHarnessLatencySummary(undefined, "claude"), null);
});

test("onboarding journey: harness_missing install target, localized zero-space copy, and desktop Welcome continuity", () => {
  const fs = require("node:fs");
  const path = require("node:path");

  // 1. resolveHarnessInstallTarget for harness_missing in-conversation install & retry
  const onlineWin = {
    id: "d-win",
    userId: "u1",
    machineId: "m-win",
    hostId: "h-win",
    status: "online",
    metadata: { platform: "windows", capabilities: ["machine_harness_action_v1"] },
  };
  const onlineMac = {
    id: "d-mac",
    userId: "u1",
    machineId: "m-mac",
    hostId: "h-mac",
    status: "online",
    metadata: { platform: "macos", capabilities: ["machine_harness_action_v1"] },
  };
  assert.deepEqual(
    resolveHarnessInstallTarget([onlineWin, onlineMac], "u1", "m-win", "codex"),
    { machineId: "m-win", hostId: "h-win", presetId: "codex", program: "Codex" },
  );
  assert.deepEqual(
    resolveHarnessInstallTarget([onlineWin, onlineMac], "u1", "m-mac", "claude"),
    { machineId: "m-mac", hostId: "h-mac", presetId: "claude", program: "Claude Code" },
  );
  // Non-owner, offline, missing capability, or custom harness must not offer install.
  assert.equal(resolveHarnessInstallTarget([onlineWin], "u2", "m-win", "codex"), null);
  assert.equal(resolveHarnessInstallTarget([{ ...onlineWin, status: "offline" }], "u1", "m-win", "codex"), null);
  assert.equal(resolveHarnessInstallTarget([{ ...onlineWin, metadata: { platform: "windows", capabilities: [] } }], "u1", "m-win", "codex"), null);
  assert.equal(resolveHarnessInstallTarget([onlineWin], "u1", "m-win", "custom"), null);
  assert.equal(resolveHarnessInstallTarget([onlineWin], "u1", "m-win", "nonexistent"), null);

  // 2. Zero-space + reply-after-enable + harness-install copy exist in both EN and ZH
  for (const locale of ["en", "zh"]) {
    const c = ONBOARDING_COPY[locale];
    assert.ok(c.zeroSpace.title.length > 0);
    assert.ok(c.zeroSpace.scratchTitle.length > 0);
    assert.ok(c.zeroSpace.importTitle.length > 0);
    assert.ok(c.zeroSpace.desktopConnected("MacBook").includes("MacBook"));
    assert.ok(c.bringThemInAndReply.length > 0);
    assert.ok(c.bringSelectedInAndReply(2).includes("2"));
    assert.ok(c.harnessInstall.installAndRetry("Codex").includes("Codex"));
    assert.ok(c.harnessInstall.installing("Codex").includes("Codex"));
  }

  // 3. Desktop first-Space creation stays in Welcome instead of auto-redirecting to legacy view="local"
  const shellStateSrc = fs.readFileSync(path.join(__dirname, "use-workspace-shell-state.ts"), "utf8");
  assert.doesNotMatch(shellStateSrc, /ssShouldAutoOpenDesktopSetup/u);

  // 4. Import-created Space Overview renders BringAgentsIn when no Agent is enabled yet
  const overviewSrc = fs.readFileSync(path.join(__dirname, "../pages/page-overview.tsx"), "utf8");
  assert.match(overviewSrc, /data-testid="overview-bring-agents"/u);
  assert.match(overviewSrc, /<BringAgentsIn\b/u);

  // 5. connect-agents wires onAgentsEnabled -> onAnswerSourceMessage, and both harness_missing surfaces wire HarnessInstallButton
  const onboardingSrc = fs.readFileSync(path.join(__dirname, "onboarding-message.tsx"), "utf8");
  assert.match(onboardingSrc, /onAgentsEnabled=\{props\.onAnswerSourceMessage\}/u);
  const chromeSrc = fs.readFileSync(path.join(__dirname, "message-row-chrome.tsx"), "utf8");
  assert.match(chromeSrc, /code === "harness_missing"[\s\S]*?<HarnessInstallButton\b/u);
  const chipSrc = fs.readFileSync(path.join(__dirname, "mention-invocation-chip.tsx"), "utf8");
  assert.match(chipSrc, /notice\.code === "harness_missing"[\s\S]*?<HarnessInstallButton\b/u);
});

test("the first-Space checkmark waits for this account's own online desktop", () => {
  const { resolveZeroSpaceDesktopMachine } = require("./zero-space-start-screen.tsx");
  const local = { client: "desktop", daemonState: "running", machineId: "here", userId: "me" };
  const online = { machineId: "here", userId: "me", status: "online", machineName: "Office" };
  const status = (daemons, extra = {}) => resolveZeroSpaceDesktopMachine({ ...local, daemons, ...extra });
  assert.equal(status([]).connected, false);
  assert.equal(status([{ ...online, status: "offline" }, { ...online, userId: "previous" },
    { ...online, machineId: "elsewhere" }]).connected, false);
  assert.equal(status([online], { daemonState: "stopped" }).connected, false);
  assert.equal(status([online], { userId: undefined }).connected, false);
  assert.equal(status([online], { machineId: undefined }).connected, false);
  assert.equal(status([online], { client: "web" }), null);
  assert.deepEqual(status([online]), { connected: true, label: "Office" });
});

test("anchored tip bridge geometry accepts only the corridor between anchor and tip", () => {
  const { hasVisibleTipRect, isPointInTipBridge } = require("./anchored-tip-geometry.ts");
  const anchor = { left: 100, right: 200, top: 20, bottom: 40 };
  const tipBelow = { left: 60, right: 240, top: 46, bottom: 100 };
  const tipAbove = { left: 60, right: 240, top: 0, bottom: 14 };

  assert.equal(hasVisibleTipRect(anchor), true);
  assert.equal(hasVisibleTipRect({ left: 10, right: 10, top: 0, bottom: 20 }), false);
  assert.equal(hasVisibleTipRect({ left: 0, right: 20, top: 5, bottom: 5 }), false);

  // Gap below anchor
  assert.equal(isPointInTipBridge({ x: 150, y: 43 }, anchor, tipBelow), true);
  assert.equal(isPointInTipBridge({ x: 70, y: 44 }, anchor, tipBelow), true);
  // Departures above, left, right, or below tip are outside the bridge
  assert.equal(isPointInTipBridge({ x: 150, y: 15 }, anchor, tipBelow), false);
  assert.equal(isPointInTipBridge({ x: 50, y: 43 }, anchor, tipBelow), false);
  assert.equal(isPointInTipBridge({ x: 250, y: 43 }, anchor, tipBelow), false);
  assert.equal(isPointInTipBridge({ x: 150, y: 110 }, anchor, tipBelow), false);

  // Gap above anchor
  assert.equal(isPointInTipBridge({ x: 150, y: 17 }, anchor, tipAbove), true);
  assert.equal(isPointInTipBridge({ x: 150, y: 45 }, anchor, tipAbove), false);

  // Non-interactive (no tip) or collapsed rects never bridge
  assert.equal(isPointInTipBridge({ x: 150, y: 43 }, anchor, null), false);
  assert.equal(isPointInTipBridge({ x: 150, y: 43 }, { left: 0, right: 0, top: 0, bottom: 0 }, tipBelow), false);
});
