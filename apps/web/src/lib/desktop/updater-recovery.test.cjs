const assert = require("node:assert/strict");
const test = require("node:test");
require("../../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  classifyDesktopUpdaterVersion,
  desktopUpdaterNeedsManualReinstall,
  desktopUpdaterNeedsQuietProbe,
  usesDesktopUpdater,
  isBrokenDesktopUpdaterError,
  resolveDesktopDirectInstallerUrl,
  safeCheckDesktopUpdates,
} = require("./updater-recovery.ts");

test("the Electron recovery wall only applies to desktop installer platforms", () => {
  for (const platform of ["darwin", "win32", "macOS", "windows", "linux"]) assert.equal(usesDesktopUpdater(platform), true);
  for (const platform of ["ios", "android", undefined]) assert.equal(usesDesktopUpdater(platform), false);
});

test("isBrokenDesktopUpdaterError matches the #2652 CJS/ESM updater error without catching network errors", () => {
  assert.equal(
    isBrokenDesktopUpdaterError("Cannot read properties of undefined (reading 'checkForUpdates')"),
    true,
  );
  assert.equal(
    isBrokenDesktopUpdaterError("Cannot read properties of undefined (reading 'autoDownload')"),
    true,
  );
  assert.equal(
    isBrokenDesktopUpdaterError("electron-updater did not export autoUpdater."),
    true,
  );
  assert.equal(isBrokenDesktopUpdaterError("The update server could not be reached."), false);
  assert.equal(isBrokenDesktopUpdaterError(undefined), false);
});

test("classifyDesktopUpdaterVersion identifies broken, ambiguous 5.1.5, and fixed desktop ranges", () => {
  assert.equal(classifyDesktopUpdaterVersion("4.16.0"), "ok");
  assert.equal(classifyDesktopUpdaterVersion("4.16.1-beta.255"), "ok");
  assert.equal(classifyDesktopUpdaterVersion("4.16.1-beta.256"), "broken");
  assert.equal(classifyDesktopUpdaterVersion("5.0.2"), "broken");
  assert.equal(classifyDesktopUpdaterVersion("5.1.4"), "broken");
  assert.equal(classifyDesktopUpdaterVersion("5.1.5"), "ambiguous");
  assert.equal(classifyDesktopUpdaterVersion("5.1.6"), "ok");
  assert.equal(classifyDesktopUpdaterVersion("5.1.6-beta.5"), "broken");
  assert.equal(classifyDesktopUpdaterVersion("5.1.6-beta.6"), "ok");
});

test("desktopUpdaterNeedsManualReinstall activates on broken versions once a fixed release exists and on exact updater error", () => {
  assert.equal(
    desktopUpdaterNeedsManualReinstall({
      version: "5.1.3",
      latestVersion: "5.1.4",
      status: { enabled: true, state: "idle", currentVersion: "5.1.3" },
    }),
    false,
  );
  assert.equal(
    desktopUpdaterNeedsManualReinstall({
      version: "5.1.3",
      latestVersion: "5.1.5",
      status: { enabled: true, state: "idle", currentVersion: "5.1.3" },
    }),
    true,
  );
  assert.equal(
    desktopUpdaterNeedsManualReinstall({
      version: "5.1.6-beta.5",
      latestVersion: "5.1.6-beta.6",
      status: { enabled: true, state: "idle", currentVersion: "5.1.6-beta.5" },
    }),
    true,
  );
  // 5.1.5 wave 1 reports the broken error from quiet check; 5.1.5 wave 2 does not.
  assert.equal(
    desktopUpdaterNeedsManualReinstall({
      version: "5.1.5",
      latestVersion: "5.1.5",
      status: {
        enabled: true,
        state: "error",
        currentVersion: "5.1.5",
        message: "Cannot read properties of undefined (reading 'checkForUpdates')",
      },
    }),
    true,
  );
  assert.equal(
    desktopUpdaterNeedsManualReinstall({
      version: "5.1.5",
      latestVersion: "5.1.5",
      status: { enabled: true, state: "not-available", currentVersion: "5.1.5" },
    }),
    false,
  );
  // An updater that already downloaded an update is clearly healthy.
  assert.equal(
    desktopUpdaterNeedsManualReinstall({
      version: "5.1.3",
      latestVersion: "5.1.5",
      status: { enabled: true, state: "downloaded", currentVersion: "5.1.3", version: "5.1.5" },
    }),
    false,
  );
});

test("desktopUpdaterNeedsQuietProbe only probes idle ambiguous 5.1.5 builds", () => {
  assert.equal(
    desktopUpdaterNeedsQuietProbe({
      version: "5.1.5",
      status: { enabled: true, state: "idle", currentVersion: "5.1.5" },
    }),
    true,
  );
  assert.equal(
    desktopUpdaterNeedsQuietProbe({
      version: "5.1.5",
      status: { enabled: true, state: "not-available", currentVersion: "5.1.5" },
    }),
    false,
  );
  assert.equal(
    desktopUpdaterNeedsQuietProbe({
      version: "5.1.6-beta.6",
      status: { enabled: true, state: "idle", currentVersion: "5.1.6-beta.6" },
    }),
    false,
  );
});

test("resolveDesktopDirectInstallerUrl targets the matching channel, platform, and Mac architecture", () => {
  assert.match(
    resolveDesktopDirectInstallerUrl({ version: "5.1.4", platform: "darwin", intelMac: false }),
    /\/api\/desktop\/releases\/stable\/latest-arm64\.dmg$/u,
  );
  assert.match(
    resolveDesktopDirectInstallerUrl({ version: "5.1.4", platform: "darwin", intelMac: true }),
    /\/api\/desktop\/releases\/stable\/latest-x64\.dmg$/u,
  );
  assert.match(
    resolveDesktopDirectInstallerUrl({ version: "5.1.6-beta.5", platform: "darwin", intelMac: false }),
    /\/api\/desktop\/releases\/dev\/latest-arm64\.dmg$/u,
  );
  assert.match(
    resolveDesktopDirectInstallerUrl({ version: "5.1.4", platform: "win32" }),
    /\/api\/desktop\/releases\/stable\/latest-x64\.exe$/u,
  );
  assert.match(
    resolveDesktopDirectInstallerUrl({ version: "5.1.4", platform: "linux" }),
    /\/download$/u,
  );
  assert.match(
    resolveDesktopDirectInstallerUrl({ version: "5.1.28-beta.1", platform: "linux" }),
    /\/download\?channel=preview$/u,
  );
});

test("safeCheckDesktopUpdates probes ambiguous 5.1.5 quietly and opens the direct installer without invoking checkForUpdates on broken wave 1", async () => {
  let manualCalls = 0;
  let quietCalls = 0;
  const opened = [];
  const statuses = [];
  const createBridge = (quietStatus) => ({
    version: "5.1.5",
    platform: "darwin",
    checkForUpdates: async () => {
      manualCalls += 1;
      return quietStatus;
    },
    checkForUpdatesQuietly: async () => {
      quietCalls += 1;
      return quietStatus;
    },
    openExternal: async (url) => {
      opened.push(url);
    },
  });
  const idleStatus = { enabled: true, state: "idle", currentVersion: "5.1.5" };

  const wave1 = await safeCheckDesktopUpdates({
    bridge: createBridge({
      enabled: true,
      state: "error",
      currentVersion: "5.1.5",
      message: "Cannot read properties of undefined (reading 'checkForUpdates')",
    }),
    currentStatus: idleStatus,
    onStatus: (status) => statuses.push(status),
  });

  assert.equal(wave1.handledByDirectInstaller, true);
  assert.equal(quietCalls, 1);
  assert.equal(manualCalls, 0);
  assert.equal(opened.length, 1);
  assert.match(opened[0], /\/api\/desktop\/releases\/stable\/latest-arm64\.dmg$/u);
  assert.equal(statuses.length, 1);

  const wave2 = await safeCheckDesktopUpdates({
    bridge: createBridge({ enabled: true, state: "not-available", currentVersion: "5.1.5" }),
    currentStatus: idleStatus,
  });

  assert.equal(wave2.handledByDirectInstaller, false);
  assert.equal(wave2.status?.state, "not-available");
  assert.equal(manualCalls, 0);
  assert.equal(opened.length, 1);
});
