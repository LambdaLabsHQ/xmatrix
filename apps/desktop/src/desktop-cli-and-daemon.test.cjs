const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { managedScratchDirectory, readDesktopSource } = require("./desktop.test-fixture.cjs");
const { agentPresetInstallCommand, installAgentPreset } = require("./agent-preset-install.ts");

const load = (spec) => import(spec);

test("CLI session context, import recovery, privacy config, and session-layout isolation", async () => {
  const cliContext = await load("./cli-context.ts");
  const isAbsolute = (candidate) => candidate.startsWith("/");
  const exists = (candidate) => ["/usr/local/bin/xmatrix", "/App/Resources/cli/xmatrix"].includes(candidate);

  for (const [installed, seed, expected] of [
    ["/usr/local/bin/xmatrix", "/App/Resources/cli/xmatrix", "/usr/local/bin/xmatrix"],
    ["/missing/xmatrix", "/App/Resources/cli/xmatrix", "/App/Resources/cli/xmatrix"],
    ["xmatrix", "/App/Resources/cli/xmatrix", "/App/Resources/cli/xmatrix"],
    ["xmatrix", "/nowhere/xmatrix", "xmatrix"],
    [null, "/nowhere/xmatrix", null],
  ]) {
    assert.equal(cliContext.resolveSessionCli({ installed, seed, exists, isAbsolute }), expected);
  }

  assert.deepEqual(cliContext.sessionCliArgs("show"), ["session", "show", "--json"]);
  assert.deepEqual(cliContext.sessionCliArgs("show", { withToken: true }), ["session", "show", "--json", "--with-token"]);
  assert.deepEqual(cliContext.sessionCliArgs("import", { withToken: true }), ["session", "import", "--stdin", "--json"]);

  const report = {
    hubUrl: "https://xmatrix-hub.xmatrix.sh",
    session: {
      hubUrl: "https://xmatrix-hub.xmatrix.sh",
      relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws/humans",
      user: { id: "user:1", email: "a@example.com", name: "A" },
      updatedAt: "1",
      expiresAt: "2",
      token: "tok",
    },
    machineId: "machine:1",
  };
  const showCalls = [];
  const context = await cliContext.readCliContext({
    executable: "/usr/local/bin/xmatrix",
    withToken: true,
    env: { PATH: "/usr/bin" },
    run: async (file, args, options) => {
      showCalls.push({ file, args, timeout: options.timeout, input: options.input });
      return { stdout: `warning line\n${JSON.stringify(report)}\n`, stderr: "" };
    },
  });
  assert.deepEqual(showCalls, [
    { file: "/usr/local/bin/xmatrix", args: ["session", "show", "--json", "--with-token"], timeout: 15_000, input: undefined },
  ]);
  assert.deepEqual(context, report);
  assert.equal(await cliContext.readCliContext({ executable: "xmatrix", env: {}, run: async () => { throw new Error("ENOENT"); } }), null);
  assert.equal(await cliContext.readCliContext({ executable: "xmatrix", env: {}, run: async () => ({ stdout: "not json\n", stderr: "" }) }), null);
  assert.deepEqual(
    await cliContext.readCliContext({
      executable: "xmatrix",
      env: {},
      run: async () => ({
        stdout: JSON.stringify({ hubUrl: "https://h", session: null, machineId: null }),
        stderr: "",
      }),
    }),
    { hubUrl: "https://h", session: null, machineId: null },
  );

  const importCalls = [];
  const payload = {
    token: "t",
    refreshToken: "r",
    user: { id: "user:1", email: "a@example.com" },
    hubUrl: "https://xmatrix-hub.xmatrix.sh",
    relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws",
  };
  const imported = await cliContext.importCliSession({
    executable: "/App/Resources/cli/xmatrix",
    payload,
    env: {},
    run: async (file, args, options) => {
      importCalls.push({ file, args, input: options.input, timeout: options.timeout });
      return {
        stdout: `${JSON.stringify({
          hubUrl: "https://xmatrix-hub.xmatrix.sh",
          userId: "user:1",
          updatedAt: "10",
          expiresAt: "20",
          daemon: "reloaded",
        })}\n`,
        stderr: "",
      };
    },
  });
  assert.deepEqual(importCalls, [
    { file: "/App/Resources/cli/xmatrix", args: ["session", "import", "--stdin", "--json"], input: `${JSON.stringify(payload)}\n`, timeout: 30_000 },
  ]);
  assert.equal(imported.daemon, "reloaded");
  await assert.rejects(
    cliContext.importCliSession({
      executable: "xmatrix",
      payload,
      env: {},
      run: async () => {
        throw new Error(
          "error: This profile is bound to https://a; refusing credentials for https://b",
        );
      },
    }),
    /bound to https:\/\/a/,
  );
  await assert.rejects(
    cliContext.importCliSession({ executable: "xmatrix", payload, env: {}, run: async () => ({ stdout: "saved\n", stderr: "" }) }),
    /did not report a session import result/,
  );

  const runJson = (obj) =>
    cliContext.importCliSession({
      executable: "xmatrix",
      payload: {},
      env: {},
      run: async () => ({ stdout: JSON.stringify(obj), stderr: "" }),
    });
  assert.equal(
    (await runJson({
      hubUrl: "https://hub",
      userId: "user:1",
      updatedAt: "1",
      expiresAt: "2",
      daemon: "machine-name-required",
    })).daemon,
    "machine-name-required",
  );
  assert.deepEqual(
    await runJson({ hubUrl: "https://hub", userId: "user:2", updatedAt: "", expiresAt: "", daemon: "owner-busy", activeRuns: 2 }),
    { hubUrl: "https://hub", userId: "user:2", updatedAt: "", expiresAt: "", daemon: "owner-busy", activeRuns: 2 },
  );
  assert.equal(
    (await runJson({
      hubUrl: "https://hub",
      userId: "user:2",
      updatedAt: "",
      expiresAt: "",
      daemon: "owner-busy",
      activeRuns: -1,
    })).activeRuns,
    undefined,
  );
  assert.equal((await runJson({ hubUrl: "https://hub", userId: "user:2", updatedAt: "3", expiresAt: "4", daemon: "restarting" })).daemon, "restarting");

  const changed = cliContext.daemonProcessChangeTracker();
  assert.deepEqual([changed(undefined), changed(100), changed(100), changed(200), changed(200)], [false, false, false, true, false]);

  const privacyCalls = [];
  let privacyState = { telemetry: false, quotaProbes: true };
  const privacyRun = async (file, args) => {
    privacyCalls.push(args);
    if (args.includes("quotaProbes") && args.includes("off")) privacyState = { ...privacyState, quotaProbes: false };
    return { stdout: `${JSON.stringify(privacyState)}\n`, stderr: "" };
  };
  assert.deepEqual(await cliContext.readCliPrivacySettings({ executable: "/bin/xmatrix", env: {}, run: privacyRun }), { telemetry: false, quotaProbes: true });
  assert.deepEqual(
    await cliContext.writeCliPrivacySetting({ executable: "/bin/xmatrix", key: "quotaProbes", enabled: false, env: {}, run: privacyRun }),
    { telemetry: false, quotaProbes: false },
  );
  assert.deepEqual(privacyCalls, [["config"], ["config", "quotaProbes", "off"], ["config"]]);
  assert.equal(await cliContext.readCliPrivacySettings({ executable: "/bin/xmatrix", env: {}, run: async () => { throw new Error("ENOENT"); } }), null);

  const installed = "/usr/local/bin/xmatrix";
  const recoverySeed = "/App/Resources/cli/xmatrix";
  for (const [version, setupMachine, expected] of [
    ["5.1.29-beta.107", true, recoverySeed],
    ["5.1.29-beta.58", true, recoverySeed],
    ["5.1.29-beta.109", true, recoverySeed],
    ["5.1.29-beta.110", true, installed],
    ["5.1.29-beta.57", true, installed],
    ["5.1.28", true, installed],
    ["unknown", true, installed],
    [null, true, installed],
    ["5.1.29-beta.107", false, installed],
  ]) {
    const calls = [];
    const probes = [];
    const req = { setupMachine, token: "fixture" };
    await cliContext.importCliSession({
      executable: installed,
      recoverySeed,
      payload: req,
      env: {},
      run: async (file, args, options) => {
        if (args[0] === "--version") {
          probes.push([file, options.input]);
          if (!version) throw new Error("unavailable");
          return { stdout: `xmatrix ${version}\n`, stderr: "" };
        }
        calls.push([file, JSON.parse(options.input)]);
        return { stdout: JSON.stringify({ hubUrl: "https://hub", userId: "owner", daemon: "owner-busy", activeRuns: 1 }), stderr: "" };
      },
    });
    assert.deepEqual(probes, setupMachine ? [[installed, undefined]] : []);
    assert.deepEqual(calls, [[expected, req]], String(version));
  }

  const pinnedCalls = [];
  await assert.rejects(
    cliContext.importCliSession({
      executable: "/custom/xmatrix",
      recoverySeed,
      env: { XMATRIX_CLI_PATH: "/custom/xmatrix" },
      payload: { setupMachine: true },
      run: async (file, args) => { pinnedCalls.push([file, args[0]]); throw new Error("timed out"); },
    }),
    /timed out/,
  );
  assert.deepEqual(pinnedCalls, [["/custom/xmatrix", "session"]]);

  const sessionSource = readDesktopSource("cli-session.ts");
  for (const rule of ["production.json", "custom-", "profiles.json", "legacy-root", "sessions", "sha256", "session.json"]) {
    assert.ok(!sessionSource.includes(rule), `cli-session.ts must not know about ${rule}`);
  }
});

test("CLI executable resolution, PATH augmentation, launcher candidates, and seed install", async (t) => {
  const [execMod, seedMod] = await Promise.all([
    load("./cli-executable.ts"),
    load("./cli-seed-install.ts"),
  ]);

  const winExists = (paths) => {
    const set = new Set(paths.map((p) => p.toLowerCase()));
    return (p) => set.has(p.toLowerCase());
  };
  const desktopExe = "C:\\Program Files\\xMatrix\\xMatrix.exe";
  const userCli = "C:\\Users\\Yuexi\\.local\\bin\\xmatrix.exe";
  assert.equal(
    execMod.resolveCliExecutable({
      platform: "win32",
      homeDir: "C:\\Users\\Yuexi",
      envPath: "C:\\Program Files\\xMatrix",
      desktopExecPath: desktopExe,
      exists: winExists([desktopExe]),
    }),
    null,
  );
  assert.equal(
    execMod.resolveCliExecutable({
      platform: "win32",
      homeDir: "C:\\Users\\Yuexi",
      envPath: "C:\\Program Files\\xMatrix",
      desktopExecPath: desktopExe,
      exists: winExists([desktopExe, userCli]),
    }),
    userCli,
  );
  assert.equal(
    execMod.resolveWindowsExecutableFromPath("xmatrix", {
      platform: "win32",
      homeDir: "C:\\Users\\Yuexi",
      envPath: "C:\\Program Files\\xMatrix;C:\\Tools",
      desktopExecPath: desktopExe,
      exists: winExists([desktopExe, "C:\\Tools\\xmatrix.exe"]),
    }),
    "C:\\Tools\\xmatrix.exe",
  );

  const winPath = execMod.augmentPath("C:\\Users\\Yuexi\\.local\\bin;c:\\users\\yuexi\\.LOCAL\\bin", {
    platform: "win32",
    homeDir: "C:\\Users\\Yuexi",
  });
  assert.equal(winPath.includes(";"), true);
  assert.equal(winPath.toLowerCase().split(";").filter((p) => p === "c:\\users\\yuexi\\.local\\bin").length, 1);

  const home = managedScratchDirectory(t, "xmatrix-desktop-path-");
  const localBin = path.join(home, ".local", "bin");
  const v20 = path.join(home, ".nvm", "versions", "node", "v20.18.1", "bin");
  const v22 = path.join(home, ".nvm", "versions", "node", "v22.14.0", "bin");
  const volta = path.join(home, ".volta", "bin");
  const opencode = path.join(home, ".opencode", "bin");
  const codexNative = path.join(home, "Library", "Application Support", "xmatrix", "codex", "current", "bin");
  for (const dir of [localBin, v20, v22, volta, opencode, codexNative]) fs.mkdirSync(dir, { recursive: true });

  const parts = execMod.augmentPath("/usr/bin", { platform: "darwin", homeDir: home }).split(":");
  assert.ok(parts.indexOf(v22) < parts.indexOf(v20));
  assert.equal(parts.includes(path.join(home, ".asdf", "shims")), false);
  assert.ok(parts.includes(opencode) && parts.includes(codexNative));
  assert.ok(parts.indexOf(localBin) < parts.indexOf(volta));
  assert.ok(parts.indexOf(volta) < parts.indexOf("/opt/homebrew/bin"));
  assert.ok(parts.indexOf(opencode) < parts.indexOf("/opt/homebrew/bin"));

  if (process.platform !== "win32") {
    const extraDir = path.join(home, "extra");
    const aliasDir = path.join(home, "alias");
    const cursorDir = path.join(home, "cursor");
    for (const dir of [extraDir, aliasDir, cursorDir]) fs.mkdirSync(dir, { recursive: true });
    const localCodex = path.join(localBin, "codex");
    const extraCodex = path.join(extraDir, "codex");
    const symlinkCodex = path.join(aliasDir, "codex");
    fs.writeFileSync(localCodex, "#!/bin/sh\necho local\n", { mode: 0o755 });
    fs.writeFileSync(extraCodex, "#!/bin/sh\necho extra\n", { mode: 0o755 });
    fs.symlinkSync(localCodex, symlinkCodex);
    fs.writeFileSync(path.join(localBin, "broken"), "not executable\n", { mode: 0o644 });

    assert.deepEqual(
      execMod.resolveLauncherCandidates(["codex", "codex", "broken"], { platform: "darwin", homeDir: home, envPath: `${aliasDir}:${extraDir}` }),
      [symlinkCodex, extraCodex],
    );
    assert.equal(execMod.resolveLauncherCandidates(["codex"], { platform: "darwin", homeDir: home, envPath: "" })[0], localCodex);

    const otherAgent = path.join(extraDir, "agent");
    const cursorAgent = path.join(cursorDir, "cursor-agent");
    const cursorAlias = path.join(cursorDir, "agent");
    for (const f of [otherAgent, cursorAgent, cursorAlias]) fs.writeFileSync(f, "#!/bin/sh\necho ok\n", { mode: 0o755 });
    assert.deepEqual(
      execMod.resolveLauncherCandidates(["agent", "cursor-agent"], {
        presetId: "cursor",
        platform: "darwin",
        homeDir: home,
        envPath: `${extraDir}:${cursorDir}`,
      }),
      [cursorAgent, cursorAlias],
    );
  }

  for (const [raw, expected] of [
    ["codex-cli 0.177.3\n", "0.177.3"],
    ["opencode v2.6.4", "2.6.4"],
    ["2026.12.15-99da7c2", "2026.12.15-99da7c2"],
    ["tool 1.2+build.9", "1.2+build.9"],
    ["tool 1.2.3.4", "1.2.3.4"],
    ["warning: something\nclaude 2.1.352 (Claude Code)", "2.1.352"],
    ["no version here", undefined],
    [`1.0.0-${"a".repeat(70)}`, undefined],
  ]) {
    assert.equal(execMod.extractProbeVersion(raw), expected);
  }

  assert.equal(
    seedMod.desktopCliSeedPath({ resourcesPath: "/Applications/xMatrix.app/Contents/Resources", platform: "darwin" }),
    path.join("/Applications/xMatrix.app/Contents/Resources", "cli", "xmatrix"),
  );
  assert.equal(
    seedMod.desktopCliSeedPath({ resourcesPath: "C:\\Program Files\\xMatrix\\resources", platform: "win32" }),
    path.join("C:\\Program Files\\xMatrix\\resources", "cli", "xmatrix.exe"),
  );
  assert.deepEqual(seedMod.cliSeedInstallArgs("/seed/xmatrix", "darwin"), ["setup", "install", "--from", "/seed/xmatrix", "--daemon", "--json"]);

  let invoked = false;
  assert.deepEqual(
    await seedMod.installCliFromSeed({
      seedPath: "/nowhere/cli/xmatrix",
      env: {},
      platform: "darwin",
      exists: () => false,
      execFileImpl: () => {
        invoked = true;
      },
    }),
    { ok: false, reason: "no-seed", message: "This build of xMatrix does not include a CLI seed (/nowhere/cli/xmatrix)." },
  );
  assert.equal(invoked, false);

  const seedCalls = [];
  const okSeed = await seedMod.installCliFromSeed({
    seedPath: "/seed/xmatrix",
    env: { PATH: "/usr/bin" },
    platform: "darwin",
    exists: () => true,
    execFileImpl: (file, args, options, cb) => {
      seedCalls.push({ file, args, timeout: options.timeout, windowsHide: options.windowsHide });
      const payload = JSON.stringify({
        installedPath: "/Users/me/.local/bin/xmatrix",
        version: "xmatrix 0.16.281",
        daemon: { manager: "launchd", definitionPath: "/Users/me/plist" },
      });
      cb(null, `noise\n${payload}\n`, "");
    },
  });
  assert.equal(okSeed.ok, true);
  assert.equal(seedCalls[0].windowsHide, true);

  const runLinuxSeed = (execFileImpl) =>
    seedMod.installCliFromSeed({
      seedPath: "/seed/xmatrix",
      env: {},
      platform: "linux",
      exists: () => true,
      execFileImpl,
    });
  assert.deepEqual(
    await runLinuxSeed((_f, _a, _o, cb) => cb(new Error("exit 1"), "", "Error: bad\n")),
    { ok: false, reason: "install-failed", message: "Error: bad" },
  );
  assert.deepEqual(
    await runLinuxSeed((_f, _a, _o, cb) =>
      cb(Object.assign(new Error("Command failed"), { code: 3 }), "", "Error: denied\n"),
    ),
    { ok: false, reason: "install-failed", message: "Error: denied", exitCode: 3 },
  );
  assert.deepEqual(
    await runLinuxSeed((_f, _a, _o, cb) => cb(null, "no json\n", "")),
    {
      ok: false,
      reason: "install-failed",
      message: "The xMatrix CLI seed did not report an install result.",
    },
  );

  const winRunKey = await seedMod.installCliFromSeed({
    seedPath: "C:\\seed\\xmatrix.exe",
    env: {},
    platform: "win32",
    exists: () => true,
    execFileImpl: (_f, _a, _o, cb) => cb(null, JSON.stringify({
      installedPath: "C:\\Users\\me\\.local\\bin\\xmatrix.exe",
      version: "xmatrix 0.16.282",
      daemon: { manager: "windows-run-key", definitionPath: "HKCU:\\Run", watchdog: false },
    }), ""),
  });
  assert.equal(seedMod.seedInstallUsedWindowsRunKey(winRunKey), true);
});

test("daemon owner parsing, failure redaction, and agent preset installation", async () => {
  const [owner, failure] = await Promise.all([
    load("./daemon-owner.ts"),
    load("./daemon-failure.ts"),
  ]);

  assert.equal(owner.parseDaemonLockPid("pid=3528\n"), 3528);
  assert.equal(owner.parseDaemonLockPid("version=1\npid=42\n"), 42);
  assert.equal(owner.parseDaemonLockPid("pid=0\n"), null);
  assert.equal(owner.parseDaemonLockPid("not a lock file\n"), null);

  for (const [cmd, expected] of [
    ["/usr/local/bin/xmatrix daemon", true],
    ["/Users/dev/.local/bin/xmatrix-real daemon", true],
    ["/usr/local/bin/xmatrix --verbose daemon", true],
    ['"C:\\Users\\dev\\.local\\bin\\xmatrix.exe" daemon', true],
    ["/Applications/xMatrix.app/Contents/MacOS/xMatrix", false],
    ["/Users/dev/.local/bin/xmatrix-real codex --yolo", false],
    ["/usr/local/bin/xmatrix help daemon", false],
    ['"C:\\Users\\dev\\.local\\bin\\xmatrix.exe" codex --yolo', false],
  ]) {
    assert.equal(owner.commandLooksLikeXmatrixDaemon(cmd), expected, cmd);
  }

  assert.deepEqual(
    owner.parsePsDaemonProcesses(
      [
        " 100 /Applications/xMatrix.app/Contents/MacOS/xMatrix",
        " 200 /Users/dev/.local/bin/xmatrix-real daemon",
        " 300 /usr/local/bin/xmatrix daemon",
        " 400 /Users/dev/.local/bin/xmatrix-real codex --yolo",
      ].join("\n"),
      300,
    ),
    [{ pid: 200, command: "/Users/dev/.local/bin/xmatrix-real daemon", source: "process-scan" }],
  );

  const refused = (code) => () => { throw Object.assign(new Error(code), { code }); };
  assert.equal(owner.daemonLockReadRefused(refused("EBUSY")), true);
  assert.equal(owner.daemonLockReadRefused(refused("ENOENT")), false);
  assert.equal(owner.daemonLockReadRefused(() => "pid=42\n"), false);
  assert.deepEqual(owner.windowsPowerShellCommand(["-Command", "Get-Date"], 5_000), {
    file: "powershell",
    args: ["-NoProfile", "-NonInteractive", "-Command", "Get-Date"],
    options: { timeout: 5_000, windowsHide: true },
  });
  const stopScript = owner.windowsDaemonTaskForceStopScript("xmatrix-daemon");
  assert.match(stopScript, /Stop-ScheduledTask -TaskName 'xmatrix-daemon'/);
  assert.match(stopScript, /Name = 'xmatrix\.exe'/);
  assert.match(stopScript, /Stop-Process -Id \$_\.ProcessId -Force/);

  const running = { state: "running", pid: 42, message: "running", updatedAt: "2026-11-20T16:00:00.000Z" };
  assert.equal(owner.daemonStatusChanged(running, { ...running, updatedAt: "2026-11-20T16:00:30.000Z" }), false);
  assert.equal(owner.daemonStatusChanged(running, { ...running, pid: 99 }), true);
  assert.equal(owner.daemonStatusChanged(running, { ...running, phase: "checking_existing" }), true);
  assert.equal(
    owner.daemonStatusChanged(running, {
      state: "error",
      message: "failed",
      failure: { stage: "service_start", detail: "denied", exitCode: 1 },
      updatedAt: running.updatedAt,
    }),
    true,
  );

  for (const loginMsg of [
    "Session refresh failed: Invalid refresh token",
    "Session refresh failed: refresh token already used",
    "Not logged in. Run xmatrix login.",
    "Session expired",
  ]) {
    assert.equal(failure.daemonFailureNeedsLogin(loginMsg), true, loginMsg);
  }
  for (const retryMsg of [
    "Session refresh failed: Authentication service is temporarily unavailable.",
    "Session refresh failed: error sending request for url (https://xmatrix-hub.xmatrix.sh/api/auth/refresh)",
    "Session refresh failed: operation timed out",
    "Session refresh failed: PostgreSQL is unavailable",
    "xMatrix daemon exited with code 1.",
  ]) {
    assert.equal(failure.daemonFailureNeedsLogin(retryMsg), false, retryMsg);
  }

  const redacted = failure.redactDaemonDetail(
    [
      "starting",
      "Error: cannot open /Users/ada/Library/Application Support/xmatrix/daemon.lock: Permission denied",
      "user ada@example.com token=abc123def",
      "GET https://xmatrix-hub.xmatrix.sh/api/auth/refresh?code=s3cret failed",
      "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload",
      "/Users/bob/bin/xmatrix exited",
    ].join("\n"),
    "/Users/ada",
  );
  assert.match(redacted, /cannot open ~\/Library\/Application Support\/xmatrix\/daemon\.lock: Permission denied/);
  assert.doesNotMatch(redacted, /ada|bob|abc123def|s3cret|eyJhbGci/);
  assert.match(redacted, /<email>/);
  assert.match(redacted, /\/Users\/…\/bin\/xmatrix exited/);
  const longDetail = failure.redactDaemonDetail(Array.from({ length: 50 }, (_, i) => `line ${i} ${"x".repeat(20)}`).join("\n"), "/Users/ada");
  assert.equal(longDetail.split("\n").length, 8);
  assert.ok(failure.redactDaemonDetail("y ".repeat(2000), "").length <= 600);

  assert.deepEqual(agentPresetInstallCommand("codex", "darwin"), {
    file: "npm",
    args: ["install", "--global", "--no-audit", "--no-fund", "@openai/codex"],
  });
  assert.deepEqual(agentPresetInstallCommand("opencode", "win32"), {
    file: "cmd.exe",
    args: ["/d", "/s", "/c", "npm install --global --no-audit --no-fund @opencode/cli"],
  });
  assert.equal(agentPresetInstallCommand("copilot", "darwin").args.at(-1), "@github/copilot");
  assert.equal(agentPresetInstallCommand("qwen", "linux").args.at(-1), "@qwen-code/qwen-code");
  assert.equal(agentPresetInstallCommand("qoder", "linux").args.at(-1), "@qoder-ai/qodercli");
  assert.deepEqual(agentPresetInstallCommand("autohand", "darwin").args.slice(-2), ["autohand-cli", "@autohandai/autohand-acp"]);
  for (const bad of ["codex & whoami", "__proto__", "constructor", "", null, { id: "codex" }]) {
    assert.throws(() => agentPresetInstallCommand(bad, "win32"));
  }
  assert.equal((await installAgentPreset("custom", {})).ok, false);
});
