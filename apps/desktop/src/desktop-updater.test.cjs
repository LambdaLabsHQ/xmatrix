const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const { desktopUpdaterEventStep } = require("@xmatrix/protocol/desktop");

const desktopRoot = path.resolve(__dirname, "..");
const distAutoUpdaterPath = path.join(desktopRoot, "dist", "auto-updater.js");
const distUpdaterModulePath = path.join(desktopRoot, "dist", "updater-module.js");
const distMainPath = path.join(desktopRoot, "dist", "main.js");

function ensureDesktopDistBuilt() {
  const srcMtime = Math.max(
    fs.statSync(path.join(__dirname, "auto-updater.ts")).mtimeMs,
    fs.statSync(path.join(__dirname, "updater-module.ts")).mtimeMs,
    fs.statSync(path.join(__dirname, "main.ts")).mtimeMs,
  );
  const distExists = [distAutoUpdaterPath, distUpdaterModulePath, distMainPath].every((p) => fs.existsSync(p));
  const distMtime = distExists
    ? Math.min(...[distAutoUpdaterPath, distUpdaterModulePath, distMainPath].map((p) => fs.statSync(p).mtimeMs))
    : 0;
  if (!distExists || distMtime < srcMtime) {
    const tscPath = require.resolve("typescript/bin/tsc", { paths: [desktopRoot] });
    execFileSync(process.execPath, [tscPath, "-p", path.join(desktopRoot, "tsconfig.json")], { cwd: desktopRoot, stdio: "pipe" });
  }
}

test("unbundled desktop CJS sources forbid dynamic import() of bare third-party packages", () => {
  const violations = [];
  for (const entry of fs.readdirSync(__dirname)) {
    if (!entry.endsWith(".ts")) continue;
    const filePath = path.join(__dirname, entry);
    const sf = ts.createSourceFile(filePath, fs.readFileSync(filePath, "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (
        ts.isCallExpression(node)
        && node.expression.kind === ts.SyntaxKind.ImportKeyword
        && node.arguments.length > 0
        && ts.isStringLiteralLike(node.arguments[0])
      ) {
        const spec = node.arguments[0].text;
        if (!spec.startsWith(".") && !spec.startsWith("node:")) violations.push(`${entry}: import(${JSON.stringify(spec)})`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  assert.deepEqual(violations, []);
});

test("compiled auto-updater defers electron-updater via AOT CJS wrapper and deduplicates init", async () => {
  ensureDesktopDistBuilt();
  const mainJs = fs.readFileSync(distMainPath, "utf8");
  assert.equal(mainJs.includes('require("electron-updater")'), false);
  assert.equal(mainJs.includes('require("./updater-module")'), false);

  const { loadAutoUpdater, createAutoUpdaterInitializer } = require(distAutoUpdaterPath);
  assert.equal(Object.keys(require.cache).some((id) => id.includes("electron-updater")), false);

  const originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === "electron") {
      return {
        app: {
          getVersion: () => "5.0.2",
          getName: () => "xMatrix",
          isPackaged: true,
          getAppPath: () => "/tmp/xmatrix",
          getPath: () => "/tmp/xmatrix-userdata",
          once: () => undefined,
          whenReady: () => Promise.resolve(),
        },
        net: { request: () => { throw new Error("unexpected network call"); } },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const updater = loadAutoUpdater();
    for (const method of ["checkForUpdates", "setFeedURL", "downloadUpdate", "quitAndInstall", "on"]) {
      assert.equal(typeof updater[method], "function");
    }
  } finally {
    Module._load = originalLoad;
  }

  let attempts = 0;
  let currentStatus = "idle";
  const statusChanges = [];
  let releaseFirst;
  const firstGate = new Promise((r) => { releaseFirst = r; });
  const initialize = createAutoUpdaterInitializer({
    checksEnabled: () => true,
    isQuitting: () => false,
    getCurrentStatus: () => currentStatus,
    onStatusChange: (status) => { currentStatus = status; statusChanges.push(status); },
    setup: async () => {
      attempts += 1;
      if (attempts === 1) {
        await firstGate;
        throw new Error("transient load failure");
      }
      return { ready: true, attempt: attempts };
    },
  });
  const first = initialize();
  const concurrent = initialize();
  assert.equal(attempts, 1);
  releaseFirst();
  await assert.rejects(first, /transient load failure/);
  await assert.rejects(concurrent, /transient load failure/);

  currentStatus = "checking";
  const recovered = await initialize();
  assert.deepEqual(recovered, { ready: true, attempt: 2 });
  assert.equal(currentStatus, "checking");
  assert.deepEqual(statusChanges, []);
  assert.equal(await initialize(), recovered);
  assert.equal(attempts, 2);
});

test("update errors, idle-install scheduling, and release-channel origin trust", async () => {
  const [errors, idle, channel] = await Promise.all([
    import("./update-errors.ts"),
    import("./idle-update-install.ts"),
    import("./release-channel.ts"),
  ]);

  assert.match(
    errors.readableUpdateErrorMessage(new Error("Code signature at URL file:///tmp/xMatrix.app did not pass validation")),
    /reinstall it once; automatic updates will resume afterwards/,
  );
  assert.match(
    errors.readableUpdateErrorMessage(new Error("code failed to satisfy specified code requirement(s)")),
    /macOS could not verify this update/,
  );
  assert.match(
    errors.readableUpdateErrorMessage(new Error("Cannot download latest-linux.yml: 404")),
    /missing its platform manifest/,
  );
  assert.equal(errors.readableUpdateErrorMessage(new Error("network unavailable")), "network unavailable");
  assert.match(errors.readableUpdateErrorMessage(new Error("x".repeat(241))), /See the desktop logs/);

  const available = desktopUpdaterEventStep({ event: "update_available", manualCheck: true, manualDownload: false, currentStatus: "checking" });
  const downloaded = desktopUpdaterEventStep({
    event: "update_downloaded",
    manualCheck: available.nextManualCheck,
    manualDownload: available.nextManualDownload,
    currentStatus: available.nextStatus,
  });
  const manualErr = desktopUpdaterEventStep({
    event: "update_error",
    manualCheck: false,
    manualDownload: downloaded.nextManualDownload,
    currentStatus: downloaded.nextStatus,
  });
  assert.equal(available.nextManualDownload, true);
  assert.equal(downloaded.notifyUser, true);
  assert.equal(manualErr.showRecoveryDialog, true);
  assert.equal(manualErr.nextManualDownload, false);
  assert.equal(
    desktopUpdaterEventStep({
      event: "update_error",
      manualCheck: false,
      manualDownload: false,
      currentStatus: "installing",
    }).showRecoveryDialog,
    true,
  );
  assert.equal(
    desktopUpdaterEventStep({
      event: "update_error",
      manualCheck: false,
      manualDownload: false,
      currentStatus: "downloading",
    }).showRecoveryDialog,
    false,
  );

  const fakeMonitor = (initial) => {
    const listeners = new Set();
    return {
      idle: initial,
      getSystemIdleTime() { return this.idle; },
      on: (_e, fn) => listeners.add(fn),
      removeListener: (_e, fn) => listeners.delete(fn),
      lock: () => [...listeners].forEach((fn) => fn()),
      listeners,
    };
  };

  const m1 = fakeMonitor(10);
  let probe1;
  let installs1 = 0;
  idle.installWhenIdle({ powerMonitor: m1, install: () => { installs1 += 1; }, setTimer: (cb) => { probe1 = cb; return 1; }, clearTimer: () => undefined });
  assert.equal(installs1, 0);
  m1.idle = idle.IDLE_INSTALL_SECONDS;
  probe1();
  probe1();
  assert.equal(installs1, 1);
  assert.equal(m1.listeners.size, 0);

  const m2 = fakeMonitor(0);
  let installs2 = 0;
  idle.installWhenIdle({ powerMonitor: m2, install: () => { installs2 += 1; }, setTimer: () => 1, clearTimer: () => undefined });
  m2.lock();
  m2.lock();
  assert.equal(installs2, 1);

  const m3 = fakeMonitor(0);
  let probe3;
  let installs3 = 0;
  const cancel = idle.installWhenIdle({
    powerMonitor: m3,
    install: () => {
      installs3 += 1;
    },
    setTimer: (cb) => {
      probe3 = cb;
      return 1;
    },
    clearTimer: () => undefined,
  });
  cancel();
  m3.idle = idle.IDLE_INSTALL_SECONDS;
  probe3();
  m3.lock();
  assert.equal(installs3, 0);

  assert.equal(channel.desktopUpdateFeedUrl("1.0.606-beta.3"), "https://xmatrix.page/api/desktop/releases/dev");
  assert.equal(channel.desktopUpdateFeedUrl("1.1.0"), "https://xmatrix.page/api/desktop/releases/stable");
  assert.equal(channel.desktopUpdateFeedUrl("1.1.0+build.7"), "https://xmatrix.page/api/desktop/releases/stable");

  const neverTrusted = [
    "http://xmatrix.sh/app",
    "http://beta.xmatrix.sh/app",
    "https://xmatrix.sh:8443/app",
    "https://xmatrix-hub.xmatrix.sh/",
    "https://www.beta.xmatrix.sh/app",
    "https://beta.xmatrix.sh.evil.example/app",
    "https://evilxmatrix.sh/app",
  ];
  for (const { version, opens, trusts, refuses } of [
    {
      version: "1.0.606-beta.3",
      opens: "https://beta.xmatrix.page/app",
      trusts: ["https://beta.xmatrix.page/app?channel=c1", "https://beta.xmatrix.sh/app?channel=c1"],
      refuses: ["https://xmatrix.sh/app", "https://www.xmatrix.sh/app", "https://xmatrix.page/app", "https://www.xmatrix.page/app"],
    },
    {
      version: "1.1.0",
      opens: "https://xmatrix.page/app",
      trusts: ["https://xmatrix.page/app?channel=c1", "https://www.xmatrix.page/login", "https://xmatrix.sh/app?channel=c1"],
      refuses: ["https://beta.xmatrix.sh/app", "https://beta.xmatrix.page/app"],
    },
  ]) {
    assert.equal(channel.desktopWebUrl(version), opens);
    for (const url of [opens, ...trusts]) assert.equal(channel.isDesktopWebOrigin(new URL(url), version), true, url);
    for (const url of [...refuses, ...neverTrusted]) assert.equal(channel.isDesktopWebOrigin(new URL(url), version), false, url);
  }
});
