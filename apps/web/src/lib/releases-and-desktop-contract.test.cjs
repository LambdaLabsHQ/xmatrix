"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const esbuild = require("esbuild");
const {
  CLIENT_COMPATIBILITY_POLICY,
  WEB_PROXY_ROUTES,
  parseDesktopDaemonFailureReport,
} = require("@xmatrix/protocol");
const { createMemoryStorage, patchGlobals } = require("./test-fixtures.cjs");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { buildReleaseManifest, hasCompleteDesktopWindowsReleaseAssets } = require("../../worker/api/releases.mjs");
const { createNativeWebWorker } = require("../../worker/api-router.mjs");
const { findDesktopReleaseAssetByAlias, parseReleaseAssetRange } = require("../../release-download.mjs");
const { admitAppCompatibility, admitRememberedAppCompatibility } = require("./app-client-compatibility.ts");
const { reportDesktopDaemonFailure } = require("./desktop-daemon-failure-report.ts");
const { capturedDiagnosticPosts } = require("./diagnostic-posts-test-capture.cjs");
const { rejoinDesktopMachine } = require("./desktop/rejoin-machine.ts");
const { exchangeDesktopCliSession, requestCliSessionExchange } = require("./desktop/session-exchange.ts");
const { nativeSessionRead } = require("./desktop/session-read.ts");
const {
  classifyDesktopUpdaterVersion,
  desktopUpdaterNeedsManualReinstall,
  desktopUpdaterNeedsQuietProbe,
  isBrokenDesktopUpdaterError,
  resolveDesktopDirectInstallerUrl,
  safeCheckDesktopUpdates,
  usesDesktopUpdater,
} = require("./desktop/updater-recovery.ts");
const {
  fetchPublishedReleaseNotes,
  hasCompleteDesktopMacReleaseAssets,
  releaseFromR2ChannelPointer,
  selectLatestPublishedGitHubReleaseByTagPrefix,
} = require("./github-release.ts");
const {
  canonicalUrlForLegacyLocation,
  captureLegacyHostVisit,
  dismissLegacyNotice,
  isLegacyNoticeDismissed,
  resolveWorkspaceMigrationNotice,
  stripLegacyHostQueryParam,
} = require("./legacy-migration-notice.ts");
const { frameWindow } = require("./extension-embed-test-frame.cjs");
const embed = require("./extension-embed.ts");
const {
  STALE_BUILD_RELOAD_COOLDOWN_MS,
  STALE_BUILD_RELOAD_STORAGE_KEY,
  WEB_BUILD_CHECK_MIN_INTERVAL_MS,
  WEB_BUILD_HIDDEN_RELOAD_DELAY_MS,
  WEB_BUILD_POLL_INTERVAL_MS,
  canAutoReloadStaleBuild,
  startWebBuildMonitor,
  tryReloadStaleBuild,
} = require("./stale-build-reload.ts");
const { describeError } = require("./user-facing-error.ts");

const flush = () => new Promise((resolve) => setImmediate(resolve));

test("github-release resolves manifests, wave notes, semver selection, R2 pointers, ranges, and Worker routes", async (t) => {
  const manifest = buildReleaseManifest(
    {
      tag_name: "cli-v1.1.1-beta.4",
      assets: [
        { name: "xmatrix-linux-x64", url: "", size: 1000, content_type: "application/octet-stream", sha256: "a".repeat(64) },
        { name: "xmatrix-linux-x64.gz", url: "", size: 300, content_type: "application/gzip", sha256: "b".repeat(64) },
        { name: "standalone.tar.gz", url: "", size: 500, content_type: "application/gzip", sha256: "c".repeat(64) },
      ],
      commitSha: "a".repeat(40),
      runId: "123",
      publishedAt: "2026-11-01T12:00:00Z",
    },
    "https://xmatrix.sh",
    "/api/cli/releases/dev",
    { XMATRIX_RELEASE_DOWNLOAD_ORIGIN: "https://dl.xmatrix.page" },
  );
  assert.equal(manifest.releaseNotesUrl, "https://xmatrix.sh/releases/1.1.1-beta.4");
  assert.deepEqual(manifest.assets.map((a) => a.name), ["xmatrix-linux-x64", "standalone.tar.gz"]);
  assert.equal(
    manifest.assets[0].browser_download_url,
    "https://dl.xmatrix.page/api/cli/releases/v/1.1.1-beta.4/xmatrix-linux-x64",
  );

  // Published notes, multi-wave preference, and docs/releases fallback
  const note = (body) => `<!-- xmatrix-release-notes:v1 -->\n${body}\n\n## Deployment receipt\n\nReceipt.`;
  const restoreFetch = patchGlobals({
    fetch: async (url) => {
      if (url.endsWith("/git/matching-refs/tags/xmatrix-v5.0.2%2Bwave.")) {
        return Response.json([
          { ref: "refs/tags/xmatrix-v5.0.2+wave.2" },
          { ref: "refs/tags/xmatrix-v5.0.2+wave.10" },
          { ref: "refs/tags/xmatrix-v5.0.2+wave.11" },
        ]);
      }
      if (url.endsWith("%2Bwave.11")) return Response.json({ tag_name: "xmatrix-v5.0.2+wave.11", draft: true, body: note("d") });
      if (url.endsWith("%2Bwave.10")) return Response.json({ tag_name: "xmatrix-v5.0.2+wave.10", draft: false, body: note("Wave 10.") });
      if (url.endsWith("/releases/tags/xmatrix-v5.0.3-beta.19")) {
        return Response.json({ tag_name: "xmatrix-v5.0.3-beta.19", draft: false, body: note("Beta.") });
      }
      if (url.endsWith("/git/matching-refs/tags/xmatrix-v1.2.0%2Bwave.")) return Response.json([]);
      if (url.endsWith("/releases/tags/xmatrix-v1.2.0")) return new Response(null, { status: 404 });
      if (url.endsWith("/contents/docs/releases/1.2.0?ref=xmatrix-v1.2.0")) {
        return Response.json([{ name: "web.md", type: "file" }, { name: "summary.md", type: "file" }]);
      }
      if (url.endsWith("/summary.md?ref=xmatrix-v1.2.0")) return new Response("Summary.");
      if (url.endsWith("/web.md?ref=xmatrix-v1.2.0")) return new Response("- Faster.");
      return new Response(null, { status: 503 });
    },
  });
  t.after(restoreFetch);
  assert.deepEqual(await fetchPublishedReleaseNotes("5.0.2"), { notes: "Wave 10.", tagName: "xmatrix-v5.0.2+wave.10" });
  assert.deepEqual(await fetchPublishedReleaseNotes("5.0.3-beta.19"), { notes: "Beta.", tagName: "xmatrix-v5.0.3-beta.19" });
  assert.deepEqual(await fetchPublishedReleaseNotes("1.2.0"), {
    notes: "Summary.\n\n## Website\n\n- Faster.",
    tagName: "xmatrix-v1.2.0",
  });
  await assert.rejects(fetchPublishedReleaseNotes("9.9.9"), /503/u);
  restoreFetch();

  // Semver selection, per-platform eligibility, aliases, R2 pointers, byte ranges
  const asset = (name) => ({ name, url: `https://e/${name}`, size: 1, content_type: "application/octet-stream" });
  const mac = (v) =>
    [
      "latest-mac.yml",
      `xMatrix-${v}-arm64.dmg`,
      `xMatrix-${v}-arm64.zip`,
      `xMatrix-${v}-arm64.dmg.blockmap`,
      `xMatrix-${v}-arm64.zip.blockmap`,
    ].map(asset);
  const win = (v) => [`xMatrix-${v}-x64.exe`, `xMatrix-${v}-x64.exe.blockmap`, "latest.yml"].map(asset);
  const macRel = { tag_name: "desktop-v0.11.18", draft: false, prerelease: false, assets: mac("0.11.18") };
  const winRel = { tag_name: "desktop-v0.11.17", draft: false, prerelease: false, assets: [...mac("0.11.17"), ...win("0.11.17")] };
  assert.equal(
    selectLatestPublishedGitHubReleaseByTagPrefix([macRel, winRel], "desktop-v", hasCompleteDesktopMacReleaseAssets)?.tag_name,
    "desktop-v0.11.18",
  );
  assert.equal(
    selectLatestPublishedGitHubReleaseByTagPrefix([macRel, winRel], "desktop-v", hasCompleteDesktopWindowsReleaseAssets)?.tag_name,
    "desktop-v0.11.17",
  );
  assert.equal(findDesktopReleaseAssetByAlias(macRel, "latest-arm64.dmg")?.name, "xMatrix-0.11.18-arm64.dmg");

  const ptr = (component, channel, tag, key) => ({
    schemaVersion: 1,
    component,
    channel,
    releaseTag: tag,
    prefix: `releases/${tag}`,
    files: [{ name: "file.bin", key, size: 42, sha256: "a".repeat(64) }],
  });
  assert.equal(
    releaseFromR2ChannelPointer(
      ptr("desktop", "stable", "desktop-v0.17.0", "releases/desktop-v0.17.0/parts/macos/1-1/file.bin"),
      "desktop",
    ).tag_name,
    "desktop-v0.17.0",
  );
  assert.equal(
    releaseFromR2ChannelPointer(ptr("cli", "dev", "cli-v1.0.6-beta.3", "releases/cli-v1.0.6-beta.3/file.bin"), "cli", "dev").prerelease,
    true,
  );
  for (const bad of [
    () => releaseFromR2ChannelPointer(ptr("desktop", "stable", "desktop-v0.17.0", "releases/other/file.bin"), "desktop"),
    () => releaseFromR2ChannelPointer(ptr("cli", "stable", "cli-v1.0.6-beta.3", "releases/cli-v1.0.6-beta.3/file.bin"), "cli", "stable"),
  ]) {
    assert.throws(bad);
  }
  assert.deepEqual(parseReleaseAssetRange("bytes=0-1023", 10_000), { offset: 0, length: 1024 });
  assert.throws(() => parseReleaseAssetRange("bytes=0-1,4-5", 10_000));

  // Worker release routes
  const objects = new Map();
  const putPtr = (component, channel, version, files) => {
    const tag = `${component}-v${version}`;
    const prefix = `releases/${tag}`;
    const meta = [];
    for (const [name, content] of files) {
      const key = `${prefix}/${name}`;
      objects.set(key, content);
      meta.push({
        name,
        key,
        size: Buffer.byteLength(content),
        sha256: createHash("sha256").update(content).digest("hex"),
      });
    }
    objects.set(
      `channels/${component}/${channel}.json`,
      JSON.stringify({ schemaVersion: 1, component, channel, releaseTag: tag, prefix, files: meta }),
    );
  };
  putPtr("desktop", "stable", "3.1.0", [["latest-mac.yml", "version: 3.1.0\n"], ["xMatrix-3.1.0-x64.AppImage", "stable-app"]]);
  putPtr("desktop", "dev", "3.1.1-beta.1", [["latest-mac.yml", "version: 3.1.1-beta.1\n"], ["xMatrix-3.1.1-beta.1-arm64.zip", "beta"]]);
  putPtr("cli", "stable", "3.1.0", [["xmatrix-linux-x64", "cli"]]);
  putPtr("android", "stable", "1.2.0", [["xmatrix.apk", "apk"]]);
  const worker = createNativeWebWorker();
  const getRel = (url) =>
    worker.fetch(new Request(url), {
      RELEASE_ASSETS: {
        async get(key) {
          const content = objects.get(key);
          return content === undefined
            ? null
            : {
                body: new Response(content).body,
                size: Buffer.byteLength(content),
                httpEtag: '"f"',
                writeHttpMetadata: (h) => h.set("content-type", "application/octet-stream"),
              };
        },
      },
    });
  assert.equal((await (await getRel("https://xmatrix.sh/api/releases/latest")).json()).releases.desktop.version, "3.1.0");
  assert.equal(await (await getRel("https://xmatrix.sh/api/desktop/releases/latest-mac.yml")).text(), "version: 3.1.1-beta.1\n");
  assert.equal(await (await getRel("https://xmatrix.sh/api/desktop/releases/stable/latest-x64.AppImage")).text(), "stable-app");
});

test("desktop bridge: daemon reports, iOS NativeBridge errors, rejoin-machine, session exchange/read, updater recovery", async (t) => {
  const app = { platform: "darwin", version: "1.0.540" };
  const sent = capturedDiagnosticPosts(t);
  const sentinel = "SENTINEL /Users/ada/private";
  reportDesktopDaemonFailure("token", { stage: "exit", exitCode: 1, detail: sentinel }, app);
  await flush();
  assert.equal(JSON.stringify(sent[0]).includes("SENTINEL"), false);
  reportDesktopDaemonFailure("token", { stage: "exit", exitCode: 1, detail: sentinel }, app, { explicit: true });
  await flush();
  assert.equal(parseDesktopDaemonFailureReport(sent[1])?.detail, sentinel);

  // iOS NativeBridge injection script error fidelity
  const swift = fs.readFileSync(path.resolve(__dirname, "../../../ios/xMatrix/NativeBridge.swift"), "utf8");
  const match = /(?:static let injectionScript =|static var injectionScript: String \{[\s\S]*?return) """\n([\s\S]*?)\n    """/.exec(swift);
  const messages = [];
  const iosWin = { webkit: { messageHandlers: { xmatrixNative: { postMessage: (m) => messages.push(m) } } } };
  vm.runInNewContext(match[1].replace(/\\\(quotedVersion\)/g, '"0.1.0"'), { window: iosWin, Error });
  t.mock.method(console, "error", () => {});
  const abortPending = iosWin.xmatrixDesktop.applePurchases({ productIds: ["p"], restore: true });
  iosWin.__xmatrixNativeResolve(messages[0].id, false, { name: "AbortError", message: "Cancelled." });
  await assert.rejects(abortPending, (e) => e.name === "AbortError" && describeError(e, "Restore") === null);

  // Rejoin machine 180-state Cartesian verification
  const local = { machineId: "mac" };
  const obs = {
    local,
    swapped: { machineId: "other" },
    missing: {},
    busy: { ...local, sessionHandoff: { userId: "me", daemon: "owner-busy", activeRuns: 2 } },
    differentOwner: { ...local, sessionHandoff: { userId: "someone", daemon: "reloaded" } },
    signedOut: local,
  };
  const replies = {
    accepted: { ...local, rejoined: true },
    unchanged: { ...local, rejoined: false },
    wrongMachine: { machineId: "other", rejoined: true },
    malformed: { ...local, rejoined: "true" },
    denied: { error: "forbidden" },
  };
  let curReply;
  const restoreRejoin = patchGlobals({
    fetch: async () => Response.json(replies[curReply], { status: curReply === "denied" ? 403 : 200 }),
  });
  try {
    for (const before of Object.keys(obs)) {
      for (const after of Object.keys(obs)) {
        for (curReply of Object.keys(replies)) {
          let reads = 0;
          let restarts = 0;
          const pending = rejoinDesktopMachine(
            {
              getContext: async () => obs[reads++ === 0 ? before : after],
              restartDaemon: async () => ({ state: String(++restarts) }),
            },
            "tok",
            "me",
            "mac",
            () => (reads === 1 ? before : after) !== "signedOut",
          );
          const admitted = before === "local" && curReply === "accepted" && after === "local";
          if (admitted) assert.equal(await pending, true);
          else if (before === "local" && curReply === "unchanged") assert.equal(await pending, false);
          else await assert.rejects(pending);
          assert.equal(restarts, Number(admitted));
        }
      }
    }
  } finally {
    restoreRejoin();
  }

  // Session exchange, nativeSessionRead, and updater recovery
  const sess = { token: "cli", user: { id: "u1" }, hubUrl: "https://h", relayUrl: "https://r" };
  let exRes = new Response(JSON.stringify(sess));
  const restoreEx = patchGlobals({
    fetch: async (url) => {
      assert.equal(url, WEB_PROXY_ROUTES.cli_exchange_session);
      return exRes.clone();
    },
  });
  try {
    assert.deepEqual(await requestCliSessionExchange("bt"), sess);
    await assert.rejects(exchangeDesktopCliSession("bt"), /local daemon session was missing/u);
    exRes = new Response(JSON.stringify({ ...sess, refreshToken: "rt" }));
    assert.deepEqual(await exchangeDesktopCliSession("bt"), { ...sess, refreshToken: "rt" });
  } finally {
    restoreEx();
  }
  const fakeRes = Response.json({ session: null });
  const restoreRead = patchGlobals({
    window: { __xmatrixNativeSessionRead: Promise.resolve(fakeRes), setTimeout: () => 0 },
  });
  try {
    assert.equal(await nativeSessionRead.take(false), fakeRes);
    assert.equal("__xmatrixNativeSessionRead" in globalThis.window, false);
  } finally {
    restoreRead();
  }

  assert.equal(usesDesktopUpdater("darwin"), true);
  assert.equal(usesDesktopUpdater("ios"), false);
  assert.equal(isBrokenDesktopUpdaterError("Cannot read properties of undefined (reading 'checkForUpdates')"), true);
  assert.equal(classifyDesktopUpdaterVersion("4.16.1-beta.256"), "broken");
  assert.equal(classifyDesktopUpdaterVersion("5.1.5"), "ambiguous");
  assert.equal(
    desktopUpdaterNeedsManualReinstall({
      version: "5.1.3",
      latestVersion: "5.1.5",
      status: { enabled: true, state: "idle", currentVersion: "5.1.3" },
    }),
    true,
  );
  assert.equal(
    desktopUpdaterNeedsQuietProbe({
      version: "5.1.5",
      status: { enabled: true, state: "idle", currentVersion: "5.1.5" },
    }),
    true,
  );
  assert.match(resolveDesktopDirectInstallerUrl({ version: "5.1.4", platform: "darwin", intelMac: true }), /latest-x64\.dmg$/u);
  const opened = [];
  const wave1 = await safeCheckDesktopUpdates({
    bridge: {
      version: "5.1.5",
      platform: "darwin",
      checkForUpdates: async () => assert.fail("skip manual check"),
      checkForUpdatesQuietly: async () => ({
        enabled: true,
        state: "error",
        currentVersion: "5.1.5",
        message: "Cannot read properties of undefined (reading 'checkForUpdates')",
      }),
      openExternal: async (u) => opened.push(u),
    },
    currentStatus: { enabled: true, state: "idle", currentVersion: "5.1.5" },
  });
  assert.equal(wave1.handledByDirectInstaller, true);
  assert.match(opened[0], /latest-arm64\.dmg$/u);
});

test("compatibility, stale-build-reload, legacy-migration, desktop-start, and push-sw contracts", async () => {
  const restoreCompat = patchGlobals({
    window: { localStorage: createMemoryStorage() },
    fetch: async () =>
      Response.json({
        compatible: true,
        code: "compatible",
        protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion,
        upgradeUrl: CLIENT_COMPATIBILITY_POLICY.upgradeUrl,
      }),
  });
  try {
    const id = (v) => ({ component: "app", version: v, protocolVersion: CLIENT_COMPATIBILITY_POLICY.protocolVersion, platform: "MacIntel" });
    await admitAppCompatibility(id("99.0.0"));
    assert.equal(admitRememberedAppCompatibility(id("99.0.1")), true);
  } finally {
    restoreCompat();
  }

  // Stale build reload cooldown & monitor
  const st = createMemoryStorage();
  let reloads = 0;
  assert.equal(tryReloadStaleBuild({ buildId: "b1", storage: st, now: 1_000, reload: () => ++reloads }), true);
  assert.equal(canAutoReloadStaleBuild({ buildId: "b1", storage: st, now: 1_000 + STALE_BUILD_RELOAD_COOLDOWN_MS - 1 }), false);
  st.setItem(STALE_BUILD_RELOAD_STORAGE_KEY, "{bad");
  assert.equal(tryReloadStaleBuild({ buildId: "b3", storage: st, now: 3_000, reload: () => ++reloads }), true);

  const timeouts = new Map();
  const intervals = new Map();
  let nextT = 1;
  let clock = 10_000;
  let hidden = false;
  let notify;
  const events = [];
  const stop = startWebBuildMonitor({
    currentBuildId: "b1",
    checkOnStart: false,
    canReloadQuietly: () => true,
    onBeforeReload: () => events.push("flush"),
    fetchBuildId: async () => "b2",
    storage: createMemoryStorage(),
    reload: () => events.push("reload"),
    now: () => clock,
    isHidden: () => hidden,
    isOnline: () => true,
    subscribeVisibility: (fn) => { notify = fn; return () => { notify = null; }; },
    setTimer: (cb, ms) => { const id = nextT++; timeouts.set(id, { cb, ms }); return id; },
    clearTimer: (id) => timeouts.delete(id),
    setPeriodic: (cb, ms) => { const id = nextT++; intervals.set(id, { cb, ms }); return id; },
    clearPeriodic: (id) => intervals.delete(id),
  });
  assert.equal([...intervals.values()][0].ms, WEB_BUILD_POLL_INTERVAL_MS);
  clock += WEB_BUILD_CHECK_MIN_INTERVAL_MS;
  notify();
  await flush();
  hidden = true;
  notify();
  clock += WEB_BUILD_HIDDEN_RELOAD_DELAY_MS + 10_000;
  hidden = false;
  notify();
  assert.deepEqual(events, ["flush", "reload"]);
  stop();

  // Legacy migration notices
  assert.equal(stripLegacyHostQueryParam("https://xmatrix.page/app?xmatrix_legacy_host=xmatrix.sh").legacyHost, "xmatrix.sh");
  assert.equal(canonicalUrlForLegacyLocation("https://xmatrix.sh/docs").canonicalHost, "xmatrix.page");
  assert.equal(
    resolveWorkspaceMigrationNotice({
      hasNativeBridge: false,
      desktopContext: null,
      desktopUpdateStatus: null,
      isExtension: false,
      legacyHostVisit: "xmatrix.sh",
    })?.kind,
    "browser-bookmark",
  );

  // desktop-start bundle budget + <head> bootstrap cascade
  const webRoot = path.resolve(__dirname, "../..");
  let built;
  try {
    built = await esbuild.build({
      entryPoints: [path.join(webRoot, "src/web/desktop-start.ts")],
      bundle: true,
      format: "iife",
      target: "es2022",
      minify: true,
      write: false,
      tsconfig: path.join(webRoot, "tsconfig.json"),
      define: {
        "process.env.NEXT_PUBLIC_AUTH_BASE_URL": JSON.stringify("https://auth.xmatrix.page"),
        "process.env.NEXT_PUBLIC_APP_URL": JSON.stringify("https://beta.xmatrix.page"),
        "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify("https://xmatrix.page"),
        "process.env": "{}",
      },
    });
  } finally {
    await esbuild.stop();
  }
  assert.ok(Buffer.byteLength(built.outputFiles[0].text, "utf8") <= 4_500);

  const channelId = "11111111-2222-4333-8444-555555555555";
  const calls = [];
  const started = Promise.withResolvers();
  const storage = createMemoryStorage({ "xmatrix:working-space:user-42": "space-acme" });
  const fetchMock = async (input) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push(url);
    if (url.endsWith("/browser-auth/get-session")) {
      return Response.json(
        { user: { id: "user-42", email: "a@t", name: "A" }, session: { token: "s1", expiresAt: new Date(Date.now() + 3600_000).toISOString() } },
        { headers: { "set-auth-jwt": "jwt-42" } },
      );
    }
    if (calls.length === 3) started.resolve();
    if (url.startsWith("/api/xmatrix/channels/page?")) return Response.json({ protocolVersion: 1, catalogRevision: 7, rows: [], nextCursor: null });
    return Response.json({
      history: {
        messages: [
          {
            messageId: "m1",
            channelId,
            sequence: 10,
            body: "hi",
            sentAt: "2026-12-18T00:00:00.000Z",
            from: { kind: "user", label: "A", userId: "user-42", email: "a@t" },
          },
        ],
        hasMore: false,
        historyHeadSequence: 10,
        contentAuthority: { protocolVersion: 1, contentRevision: 55 },
      },
      openBundle: { channelId, spaceId: "space-acme", linkedPages: [], memoryCursorTrail: [] },
    });
  };
  const win = {
    location: new URL(`https://beta.xmatrix.page/app/acme/channels/team--${channelId}`),
    localStorage: storage,
    fetch: fetchMock,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  win.top = win;
  win.parent = win;
  const restoreHead = patchGlobals({
    window: win,
    localStorage: storage,
    fetch: fetchMock,
    document: { visibilityState: "visible", addEventListener: () => {}, removeEventListener: () => {} },
  });
  const prevEnv = [process.env.NEXT_PUBLIC_AUTH_BASE_URL, process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL];
  process.env.NEXT_PUBLIC_AUTH_BASE_URL = "https://auth.xmatrix.page";
  process.env.NEXT_PUBLIC_APP_URL = "https://beta.xmatrix.page";
  process.env.NEXT_PUBLIC_SITE_URL = "https://xmatrix.page";
  try {
    for (const rel of ["./site-url.ts", "./auth-base-url.ts", "./auth-client.ts", "../web/desktop-start.ts"]) {
      delete require.cache[require.resolve(rel)];
    }
    require("../web/desktop-start.ts");
    await started.promise;
    const { takeResolvedPrestartedBrowserSession } = require("./auth-client.ts");
    assert.equal(takeResolvedPrestartedBrowserSession()?.user?.id, "user-42");
    const { fetchChannelHistory } = require("../components/dashboard/workspace-admin-views.tsx");
    const page = await fetchChannelHistory("jwt-42", channelId, { limit: 40, includeOpenBundle: true });
    assert.equal(page.contentRevision, 55);
    assert.equal(calls.length, 3);
  } finally {
    restoreHead();
    [process.env.NEXT_PUBLIC_AUTH_BASE_URL, process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL] = prevEnv;
  }

  // push-sw.js shell caching, reload, SW_ERROR relay, and staging guards
  const swSource = fs.readFileSync(path.join(__dirname, "../../public/push-sw.js"), "utf8");
  const loadSw = ({ cachedShell, freshShell, fetchImpl } = {}) => {
    const listeners = new Map();
    const store = new Map(cachedShell ? [["/app", cachedShell]] : []);
    const clientMessages = [];
    const makeRes = (body, { status = 200, type = "basic", contentType = "text/html" } = {}) => ({
      ok: status >= 200 && status < 300,
      status,
      type,
      body,
      text: async () => body,
      headers: { get: () => contentType },
      clone: () => makeRes(body, { status, type, contentType }),
    });
    const keyOf = (k) => (typeof k === "string" ? k : k.url);
    vm.runInNewContext(swSource, {
      URL, Response, Map, Set, Promise, Date, setTimeout, clearTimeout,
      self: {
        location: { origin: "https://beta.xmatrix.sh" },
        navigator: { onLine: true },
        clients: { matchAll: async () => [{ postMessage: (m) => clientMessages.push(m) }], claim: async () => {} },
        addEventListener: (type, fn) => listeners.set(type, fn),
      },
      caches: {
        open: async () => ({
          match: async (k) => (store.has(keyOf(k)) ? makeRes(store.get(keyOf(k))) : undefined),
          put: async (k, v) => store.set(keyOf(k), v.body),
          keys: async () => [...store.keys()],
          delete: async (k) => store.delete(keyOf(k)),
        }),
      },
      Request: class { constructor(url) { this.url = url; } },
      fetch: async (req, init) => (fetchImpl ? fetchImpl(req, init) : makeRes(freshShell)),
    });
    const dispatch = async (request) => {
      let responded;
      const waits = [];
      listeners.get("fetch")({
        request,
        respondWith: (p) => { responded = p; },
        waitUntil: (p) => waits.push(Promise.resolve(p)),
      });
      const res = await responded;
      await Promise.all(waits);
      return res;
    };
    return {
      store,
      clientMessages,
      navigate: async (cache) => (await dispatch({ method: "GET", url: "https://beta.xmatrix.sh/app", mode: "navigate", cache })).body,
      fetchStatic: (p) => dispatch({ method: "GET", url: `https://beta.xmatrix.sh${p}`, mode: "cors", credentials: "same-origin" }),
    };
  };
  const sw1 = loadSw({ cachedShell: "old", freshShell: "new" });
  assert.equal(await sw1.navigate("default"), "old");
  assert.equal(sw1.store.get("/app"), "new");
  assert.equal(await loadSw({ cachedShell: "old", freshShell: "new" }).navigate("reload"), "new");
  const swFail = loadSw({ fetchImpl: async () => { throw new TypeError("Failed to fetch"); } });
  assert.equal((await swFail.fetchStatic("/assets/broken-1234abcd.js")).type, "error");
  assert.equal(swFail.clientMessages[0].kind, "static_asset_fetch_failed");
});

test("extension-embed and legacy-migration-notice cover remaining IPC and notice branches", async (t) => {
  const EXT = "chrome-extension://kaickfjmldmlelnfijaahialjpnebnak";
  const win = frameWindow(EXT);
  let composing = false;
  win.parent.document = { getElementById: () => ({ dataset: { composing: String(composing) } }) };
  win.location.search = "?tab=7";
  const sidePanelOpened = [];
  const runtimeSent = [];
  const openedTabs = [];
  win.open = (u) => openedTabs.push(u);
  win.chrome = {
    sidePanel: { open: async (opts) => sidePanelOpened.push(opts) },
    runtime: {
      sendMessage: async (msg) => {
        runtimeSent.push(msg);
      },
    },
  };
  const restoreEmbed = patchGlobals({
    window: win,
    HTMLInputElement: class {},
    HTMLTextAreaElement: class {},
    document: { documentElement: { dataset: { inlinePopover: "true" } }, activeElement: null },
  });
  t.after(restoreEmbed);
  const send = (data) =>
    win.dispatch({ source: win.parent, origin: EXT, data: { protocol: "xmatrix-embed/1", ...data } });

  // requestEmbedSession signed-out, session-unavailable, timeout, and unsolicited subscribers
  const signedOutP = embed.requestEmbedSession(EXT, { timeoutMs: 200 });
  send({ type: "signed-out", id: win.parent.posted.at(-1).message.id });
  assert.equal(await signedOutP, null);
  const unavailP = embed.requestEmbedSession(EXT, { timeoutMs: 200 });
  send({ type: "session-unavailable", id: win.parent.posted.at(-1).message.id });
  await assert.rejects(unavailP, /temporarily unavailable/u);
  await assert.rejects(embed.requestEmbedSession(EXT, { timeoutMs: 10 }), /temporarily unavailable/u);

  const events = [];
  const unsubs = [
    embed.subscribeEmbedSignOut(EXT, () => events.push("signed-out")),
    embed.subscribeEmbedSession(EXT, (s) => events.push(`session:${s.token}`)),
    embed.subscribeEmbedStartConversation((s) => events.push(`start:${s.id}`)),
    embed.subscribeEmbedEarlyInput((i) => events.push(`early:${i.text}:${Boolean(i.focus)}`)),
    embed.subscribeEmbedFocusComposer(() => events.push("focus")),
    embed.subscribeEmbedPage((p) => events.push(`page:${p?.href ?? "none"}`)),
    embed.subscribeEmbedRecent((r) => events.push(`recent:${r.length}`)),
    embed.subscribeEmbedBoundTabs((u) => events.push(`tabs:${u.channelId}:${u.tabs.length}`)),
    embed.subscribeEmbedStageQuote({
      onStage: () => {},
      onUnstage: (o) => events.push(`unstage:${o.soft}`),
      onHostSelectionCleared: () => events.push("cleared"),
    }),
    embed.subscribeEmbedOpen((p, ch, pend) => {
      events.push(`open:${p}:${Boolean(ch)}:${Boolean(pend)}`);
      return true;
    }),
  ];

  send({ type: "signed-out", id: "correlated" });
  send({ type: "signed-out" });
  send({
    type: "session",
    token: "fresh",
    user: { id: "u1", email: "a@b.c", name: "Ada", avatarUrl: "https://a/x.png" },
  });
  send({
    type: "start-conversation",
    id: "sc-1",
    body: "Ask",
    requestKey: "rk-12345678",
    clientMessageId: "cm-12345678",
    href: "https://a.test",
    launch: false,
  });
  send({ type: "seed-early-input", text: "hi", focus: true, appendAtEnd: true });
  composing = true;
  send({ type: "focus-composer" });
  composing = false;
  send({ type: "focus-composer" });
  send({ type: "page", title: "One", href: "https://a.example/one" });
  send({
    type: "recent",
    recent: [
      { path: "/app/s1/channels/c1", title: "T", href: "https://a.test" },
      { path: "bad", href: "ftp://x" },
    ],
  });
  send({
    type: "bound-tabs",
    channelId: "c1",
    tabs: [
      { tabId: 3, title: "A", href: "https://a.test", current: true, active: true },
      { tabId: 3, title: "Dup", href: "https://a.test" },
    ],
  });
  send({ type: "unstage-quote", soft: true });
  send({ type: "host-selection-cleared" });
  send({ type: "host-tab", tabId: 9 });
  send({
    type: "open",
    path: "/app/s1/channels/c1",
    channel: { id: "c1", spaceId: "s1" },
    pending: {
      clientMessageId: "msg_12345678",
      body: "Hello",
      metadata: { browserPage: { href: "https://a.test", title: "A" } },
    },
  });
  assert.equal(embed.openEmbedAddress("/app/s1/channels/c1"), true);
  for (const stop of unsubs) stop();
  assert.equal(embed.openEmbedAddress("/app/s1/channels/c1"), false);
  assert.ok(events.includes("signed-out") && events.includes("session:fresh"));
  assert.ok(events.includes("start:sc-1") && events.includes("focus") && events.includes("recent:1"));
  assert.ok(events.includes("tabs:c1:1") && events.includes("unstage:true") && events.includes("cleared"));
  assert.ok(events.includes("open:/app/s1/channels/c1:true:true"));

  // Announcements, inline outbox IPC, side panel open, compatibility headers, and copyHostPassage
  assert.equal(embed.isExtensionInlinePopover(), true);
  assert.equal(embed.isExtensionCompanion(), true);
  embed.announceEmbedAccount(EXT, { id: "u1", email: "a@b.c", name: "Ada" });
  embed.announceEmbedSpace({ id: "s1", name: "Space" });
  embed.announceEmbedSignOut(EXT);
  embed.announceEmbedUpgradeRequired(EXT);
  assert.equal(embed.requestEmbedSignIn(), true);
  embed.announceEmbedEngaged();
  embed.announceEmbedEditingState(true);
  embed.announceEmbedContentHeight(320.4);
  embed.announceEmbedComposerReady(true);
  embed.announceEmbedComposerFocused();
  embed.announceEmbedPendingSends(2);
  embed.announceEmbedChannelDisplayed("/app/s1/channels/c1");
  embed.announceEmbedDetachTab(3);
  embed.announceEmbedAttachCurrentTab({ spaceId: "s1", channelId: "c1", title: "Flow" });
  embed.announceEmbedPageThread({ path: "/app/s1/channels/c1", title: "Flow", href: "https://a.test" });
  embed.announceEmbedClearPageThread({ draft: "draft", error: "err" });
  embed.openEmbedInTab("https://a.test/tab");
  embed.announceEmbedOutboxRegister({ clientMessageId: "cm-1", body: "hi" });
  embed.announceEmbedOutboxAck("cm-1");
  assert.equal(runtimeSent.length, 2);

  globalThis.chrome = win.chrome;
  embed.openEmbedSidePanel({ spaceId: "s1", channelId: "c1", messageId: "m-1" });
  assert.equal(sidePanelOpened[0].tabId, 9);
  delete globalThis.chrome;

  embed.markExtensionAskSurface("ask-tok");
  assert.equal(embed.extensionAskToken(), "ask-tok");
  assert.ok(Object.keys(embed.embedClientCompatibilityHeaders()).length > 0);
  assert.equal(embed.embedRawBrowserPage()?.href, "https://a.example/one");

  let prevented = false;
  embed.openWebPageLink(
    {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      preventDefault: () => { prevented = true; },
    },
    "https://a.test",
  );
  assert.equal(prevented, true);

  // External runtime error & Play Console bucket fallback paths + copyHostPassage
  const extWin = {
    location: { origin: "https://xmatrix.page", ancestorOrigins: [] },
    setTimeout,
    clearTimeout,
    open: (u) => openedTabs.push(u),
    getSelection: () => ({ isCollapsed: true, toString: () => "" }),
    chrome: { runtime: { lastError: { message: "gone" }, sendMessage: (_id, _m, cb) => cb(undefined) } },
  };
  extWin.parent = extWin;
  globalThis.window = extWin;
  assert.equal(embed.showEmbedWebPage("https://a.test/fallback"), true);
  assert.equal(openedTabs.at(-1), "https://a.test/fallback");
  assert.deepEqual(await embed.deliverExtensionSignInCode({ code: "c", state: "s" }), {
    ok: false,
    error: "gone",
  });
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 200 }), { status: "unavailable" });
  extWin.chrome.runtime.lastError = undefined;
  const reportsUrl = "https://play.google.com/console/u/0/reports";
  extWin.chrome.runtime.sendMessage = (_id, _m, cb) =>
    cb({ ok: true, value: { status: "not-found", downloadReportsUrl: reportsUrl } });
  assert.equal((await embed.requestPlayConsoleBucket({ timeoutMs: 200 })).downloadReportsUrl, reportsUrl);
  extWin.chrome.runtime.sendMessage = (_id, _m, cb) => cb({ ok: true, value: { status: "no-permission" } });
  assert.deepEqual(await embed.requestPlayConsoleBucket({ timeoutMs: 200 }), { status: "no-permission" });

  const clip = new Map();
  let clipPrevented = false;
  embed.copyHostPassage(
    {
      preventDefault: () => { clipPrevented = true; },
      clipboardData: { setData: (k, v) => clip.set(k, v) },
    },
    { text: "Quoted", html: "<b>Quoted</b>" },
  );
  assert.equal(clipPrevented, true);
  assert.equal(clip.get("text/html"), "<b>Quoted</b>");
  restoreEmbed();

  // legacy-migration-notice: captureLegacyHostVisit, dismiss cooldown, and all native/extension branches
  const storage = createMemoryStorage();
  const replaced = [];
  const legacyHref = "https://xmatrix.page/app?xmatrix_legacy_host=www.xmatrix.sh&foo=1#h";
  const restoreLegacy = patchGlobals({
    window: {
      localStorage: storage,
      location: { href: legacyHref, hostname: "xmatrix.page" },
      history: { state: null, replaceState: (_s, _t, u) => replaced.push(u) },
    },
    document: { referrer: "https://beta.xmatrix.sh/app" },
  });
  t.after(restoreLegacy);

  const betaCanon = canonicalUrlForLegacyLocation(
    "https://beta.xmatrix.sh:8443/app?xmatrix_legacy_host=xmatrix.sh",
  );
  assert.equal(betaCanon?.canonicalHref, "https://beta.xmatrix.page/app");
  assert.equal(canonicalUrlForLegacyLocation("https://xmatrix.page/app"), null);
  assert.equal(stripLegacyHostQueryParam("not-a-url").legacyHost, null);
  assert.equal(captureLegacyHostVisit(10_000), "www.xmatrix.sh");
  assert.equal(replaced[0], "/app?foo=1#h");

  globalThis.window.location.href = "https://xmatrix.page/app";
  assert.equal(captureLegacyHostVisit(10_000), "beta.xmatrix.sh");
  globalThis.document.referrer = "";
  assert.equal(captureLegacyHostVisit(10_000 + 60_000), "beta.xmatrix.sh");
  assert.equal(captureLegacyHostVisit(10_000 + 20 * 60_000), null);

  assert.equal(isLegacyNoticeDismissed("n1", 1_000), false);
  dismissLegacyNotice("n1", 1_000);
  assert.equal(isLegacyNoticeDismissed("n1", 2_000), true);
  assert.equal(isLegacyNoticeDismissed("n1", 1_000 + 8 * 24 * 60 * 60_000), false);

  const advisory = { recommendedVersion: "5.2.0", message: "Please update" };
  const baseInput = {
    hasNativeBridge: false,
    desktopContext: null,
    desktopUpdateStatus: null,
    isExtension: false,
    legacyHostVisit: null,
  };
  assert.equal(resolveWorkspaceMigrationNotice({ ...baseInput, isExtension: true, advisory })?.kind, "extension-update");
  assert.equal(resolveWorkspaceMigrationNotice({ ...baseInput, isExtension: true }), null);

  const iosNotice = resolveWorkspaceMigrationNotice({
    ...baseInput,
    hasNativeBridge: true,
    desktopContext: { client: "ios", platform: "ios", version: "1.0.0", startUrl: "https://xmatrix.sh/app" },
    advisory,
  });
  assert.match(iosNotice.message, /xmatrix\.sh/u);

  const androidNotice = resolveWorkspaceMigrationNotice({
    ...baseInput,
    hasNativeBridge: true,
    desktopContext: {
      client: "android",
      platform: "android",
      version: "1.0.0",
      startUrl: "https://beta.xmatrix.sh/app",
    },
    advisory,
  });
  assert.match(androidNotice.message, /beta\.xmatrix\.page/u);

  const brokenDesktop = resolveWorkspaceMigrationNotice({
    ...baseInput,
    hasNativeBridge: true,
    desktopContext: { client: "desktop", platform: "darwin", version: "5.1.3", startUrl: "https://xmatrix.sh/app" },
    desktopUpdateStatus: { state: "available", version: "5.2.0" },
    latestDesktopVersion: "5.2.0",
  });
  assert.equal(brokenDesktop?.requiresManualReinstall, true);

  const legacyDesktop = resolveWorkspaceMigrationNotice({
    ...baseInput,
    hasNativeBridge: true,
    desktopContext: { client: "desktop", platform: "darwin", version: "5.2.0", startUrl: "https://xmatrix.sh/app" },
    desktopUpdateStatus: { state: "available", version: "5.3.0" },
  });
  assert.match(legacyDesktop.message, /xmatrix\.sh/u);

  const cleanDesktop = resolveWorkspaceMigrationNotice({
    ...baseInput,
    hasNativeBridge: true,
    desktopContext: { client: "desktop", platform: "darwin", version: "5.2.0", startUrl: "https://xmatrix.page/app" },
  });
  assert.equal(cleanDesktop, null);
});
