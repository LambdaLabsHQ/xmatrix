const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  canonicalUrlForLegacyLocation,
  resolveWorkspaceMigrationNotice,
  stripLegacyHostQueryParam,
} = require("./legacy-migration-notice.ts");

const advisory = (recommendedVersion = "5.0.2", message = "Update to 5.0.2 or later.") => ({
  code: "client_update_recommended",
  recommendedVersion,
  upgradeUrl: "https://xmatrix.page/download",
  message,
});

function resolve(overrides = {}) {
  return resolveWorkspaceMigrationNotice({
    hasNativeBridge: false,
    desktopContext: null,
    desktopUpdateStatus: null,
    isExtension: false,
    legacyHostVisit: null,
    ...overrides,
  });
}

test("legacy query hints strip cleanly while preserving all other query params and hash", () => {
  assert.deepEqual(
    stripLegacyHostQueryParam("https://xmatrix.page/app/space-1?view=pages&xmatrix_legacy_host=xmatrix.sh#message:m1"),
    { legacyHost: "xmatrix.sh", cleanedPath: "/app/space-1?view=pages#message:m1" },
  );
  assert.deepEqual(
    stripLegacyHostQueryParam("https://xmatrix.page/app?xmatrix_legacy_host=evil.example"),
    { legacyHost: null, cleanedPath: "/app" },
  );
  assert.deepEqual(
    stripLegacyHostQueryParam("https://xmatrix.page/app?view=messages"),
    { legacyHost: null, cleanedPath: null },
  );
});

test("legacy site locations map to their canonical .page URL without keeping the hint param", () => {
  assert.deepEqual(
    canonicalUrlForLegacyLocation("https://xmatrix.sh/docs/setup?xmatrix_legacy_host=xmatrix.sh#install"),
    { legacyHost: "xmatrix.sh", canonicalHost: "xmatrix.page", canonicalHref: "https://xmatrix.page/docs/setup#install" },
  );
  assert.deepEqual(
    canonicalUrlForLegacyLocation("https://beta.xmatrix.sh/download"),
    { legacyHost: "beta.xmatrix.sh", canonicalHost: "beta.xmatrix.page", canonicalHref: "https://beta.xmatrix.page/download" },
  );
  assert.equal(canonicalUrlForLegacyLocation("https://xmatrix.page/docs"), null);
});

function desktopResolve(version, startUrl, latestDesktopVersion, extra = {}) {
  return resolve({
    hasNativeBridge: true,
    bridgePlatform: "darwin",
    desktopContext: { platform: "darwin", version, startUrl },
    desktopUpdateStatus: { enabled: true, state: "idle", currentVersion: version },
    latestDesktopVersion,
    ...extra,
  });
}

test("browser visitors redirected from .sh receive a bookmark notice, while native shells never see bookmark text", () => {
  const browser = resolve({ legacyHostVisit: "xmatrix.sh" });
  assert.equal(browser?.kind, "browser-bookmark");
  assert.equal(browser?.canonicalHost, "xmatrix.page");

  // Native shells with no available update yet stay quiet instead of showing a browser bookmark banner.
  assert.equal(desktopResolve("5.1.1", "https://xmatrix.sh/app", "5.1.1", { legacyHostVisit: "xmatrix.sh" }), null);
});

test("desktop shells starting on .sh prompt to update as soon as a newer channel build or updater release exists", () => {
  const withNewRelease = desktopResolve("5.1.1", "https://xmatrix.sh/app", "5.1.3", { legacyHostVisit: "xmatrix.sh" });
  assert.equal(withNewRelease?.kind, "desktop-update");
  assert.equal(withNewRelease?.targetVersion, "5.1.3");
  assert.match(withNewRelease?.message ?? "", /xmatrix\.sh.*xmatrix\.page/u);

  assert.equal(desktopResolve("5.1.3", "https://xmatrix.page/app", "5.1.4"), null);

  const brokenStable = desktopResolve("5.1.3", "https://xmatrix.page/app", "5.1.5");
  assert.equal(brokenStable?.kind, "desktop-update");
  assert.equal(brokenStable?.requiresManualReinstall, true);
  assert.match(brokenStable?.id ?? "", /^desktop-reinstall:5\.1\.5$/u);

  const brokenWave1 = desktopResolve("5.1.5", "https://xmatrix.page/app", "5.1.5", {
    desktopUpdateStatus: {
      enabled: true,
      state: "error",
      currentVersion: "5.1.5",
      message: "Cannot read properties of undefined (reading 'checkForUpdates')",
    },
  });
  assert.equal(brokenWave1?.kind, "desktop-update");
  assert.equal(brokenWave1?.requiresManualReinstall, true);

  assert.equal(desktopResolve("5.1.5", "https://xmatrix.page/app", "5.1.5"), null);
  assert.equal(desktopResolve("5.1.6-beta.6", "https://beta.xmatrix.page/app", "5.1.6-beta.6"), null);
});

test("iOS, Android, and Chrome extension shells surface store update links when an advisory applies", () => {
  for (const [platform, kind, pattern] of [
    ["ios", "ios-update", /apps\.apple\.com/u],
    ["android", "android-update", /play\.google\.com/u],
  ]) {
    const mobile = resolve({
      hasNativeBridge: true,
      bridgeClient: platform,
      bridgePlatform: platform,
      desktopContext: { client: platform, platform, version: "5.0.1", startUrl: "https://xmatrix.sh/app" },
      advisory: advisory("5.0.2"),
      legacyHostVisit: "xmatrix.sh",
    });
    assert.equal(mobile?.kind, kind);
    assert.match(mobile?.actionUrl ?? "", pattern);
  }

  const ext = resolve({
    advisory: advisory("5.0.2", "Update your xMatrix Chrome extension to 5.0.2 or later."),
    isExtension: true,
  });
  assert.equal(ext?.kind, "extension-update");
  assert.match(ext?.actionUrl ?? "", /chromewebstore\.google\.com/u);
});
