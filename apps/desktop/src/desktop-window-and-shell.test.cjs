const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");
const { readDesktopSource } = require("./desktop.test-fixture.cjs");

const load = (spec) => import(spec);

test("window registry: primary window selection, cascade bounds, internal URL guard, Space lookup, and badge aggregation", async () => {
  const {
    pickPrimaryWindowId,
    cascadeBounds,
    resolveInternalAppUrl,
    appSpaceKey,
    findWindowForTarget,
    aggregateBadge,
  } = await load("./window-registry.ts");

  const win = (id, overrides = {}) => ({ id, destroyed: false, focused: false, ...overrides });
  assert.equal(pickPrimaryWindowId([win(1), win(2, { focused: true })], 1), 2);
  assert.equal(pickPrimaryWindowId([win(1), win(2)], 2), 2);
  assert.equal(pickPrimaryWindowId([win(1), win(2)], null), 1);
  assert.equal(pickPrimaryWindowId([win(1, { destroyed: true }), win(2)], 1), 2);
  assert.equal(pickPrimaryWindowId([win(1, { destroyed: true, focused: true }), win(2)], 1), 2);
  assert.equal(pickPrimaryWindowId([win(1, { destroyed: true })], 1), null);
  assert.equal(pickPrimaryWindowId([], null), null);

  const workArea = { x: 0, y: 25, width: 1600, height: 1000 };
  const size = { width: 1280, height: 860 };
  assert.deepEqual(cascadeBounds(null, workArea, size), { x: 160, y: 95 });
  assert.deepEqual(cascadeBounds({ x: 160, y: 95, ...size }, workArea, size), { x: 192, y: 127 });
  assert.deepEqual(cascadeBounds({ x: 160, y: 140, ...size }, workArea, size), { x: 32, y: 57 });
  assert.deepEqual(cascadeBounds({ x: 300, y: 95, ...size }, workArea, size), { x: 32, y: 57 });

  assert.equal(
    resolveInternalAppUrl("https://xmatrix.sh/app", "/app/space-a/channels"),
    "https://xmatrix.sh/app/space-a/channels",
  );
  assert.equal(
    resolveInternalAppUrl("http://localhost:3001/app", "/app/space-a?view=overview"),
    "http://localhost:3001/app/space-a?view=overview",
  );
  for (const bad of [
    "https://evil.example/app",
    "//evil.example/app",
    "/\\evil.example/app",
    "\\app\\space-a",
    "app/space-a",
    "javascript:alert(1)",
    "xmatrix://deep-link",
    "",
  ]) {
    assert.equal(resolveInternalAppUrl("https://xmatrix.sh/app", bad), null, bad);
  }

  for (const [url, expected] of [
    ["https://xmatrix.sh/app/space-a/channels/c1", "space-a"],
    ["https://xmatrix.sh/app/space-a", "space-a"],
    ["https://xmatrix.sh/app", null],
    ["https://xmatrix.sh/app?view=overview", null],
    ["https://xmatrix.sh/docs", null],
    ["not a url", null],
  ]) {
    assert.equal(appSpaceKey(url), expected, url);
  }

  const windows = [
    { ...win(1), url: "https://xmatrix.sh/app/space-a/channels" },
    { ...win(2), url: "https://xmatrix.sh/app/space-b/channels" },
    { ...win(3, { destroyed: true }), url: "https://xmatrix.sh/app/space-c" },
  ];
  assert.equal(findWindowForTarget(windows, "https://xmatrix.sh/app/space-b/channels/c9"), 2);
  assert.equal(findWindowForTarget(windows, "https://xmatrix.sh/app/space-c"), null);
  assert.equal(findWindowForTarget(windows, "https://xmatrix.sh/app"), null);

  assert.deepEqual(aggregateBadge([{ key: "space-a", mentionCount: 2 }, { key: "space-b", mentionCount: 3 }]), { mentionCount: 5 });
  assert.deepEqual(aggregateBadge([{ key: "space-a", mentionCount: 4 }, { key: "space-a", mentionCount: 4 }]), { mentionCount: 4 });
  assert.deepEqual(aggregateBadge([]), { mentionCount: 0 });
  assert.deepEqual(aggregateBadge([{ key: "space-a", mentionCount: Number.NaN }]), { mentionCount: 0 });
});

test("window chrome, navigation, deep links, and load-failure page contracts", async () => {
  const [chrome, nav, deepLink, loadFailure] = await Promise.all([
    load("./window-chrome.ts"),
    load("./window-navigation.ts"),
    load("./deep-link.ts"),
    load("./load-failure.ts"),
  ]);

  assert.equal(chrome.DEFAULT_SHELL_BACKGROUND_COLOR, "#f5efe5");
  const winOpts = chrome.desktopTitleBarOptions("win32", { x: 18, y: 18 });
  assert.equal(winOpts.titleBarStyle, "hidden");
  assert.deepEqual(winOpts.titleBarOverlay, { ...chrome.WINDOWS_TITLE_BAR_OVERLAY });
  assert.equal("trafficLightPosition" in winOpts, false);
  assert.deepEqual(chrome.desktopTitleBarOptions("darwin", { x: 18, y: 18 }), {
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 18, y: 18 },
  });
  assert.deepEqual(chrome.desktopTitleBarOptions("linux", { x: 18, y: 18 }), { titleBarStyle: "default" });

  for (const url of ["https://xmatrix.sh/docs", "https://example.com/path?q=1", "mailto:support@xmatrix.sh"]) {
    assert.deepEqual(nav.planWindowOpen(url), { kind: "external", url });
  }
  for (const denied of ["xmatrix://channel/example", "javascript:alert(1)", "/relative-path"]) {
    assert.deepEqual(nav.planWindowOpen(denied), { kind: "deny" });
  }

  for (const [input, expected] of [
    ["xmatrix://connect/oauth?state=s.sig&code=c%2F1&via=desktop&evil=1", "/connect/oauth?state=s.sig&code=c%2F1"],
    [
      "xmatrix://connect/oauth?flow=notion-import&state=s.sig&code=c%2F1&via=desktop&evil=1",
      "/connect/oauth?state=s.sig&code=c%2F1&flow=notion-import",
    ],
    [
      "xmatrix://connect/oauth?flow=notion-import&state=s.sig&error=access_denied",
      "/connect/oauth?state=s.sig&flow=notion-import&error=access_denied",
    ],
    ["xmatrix://connect/oauth?code=c", "/app"],
    ["xmatrix://connect/oauth?state=a&state=b", "/app"],
    ["xmatrix://connect/elsewhere?state=a", "/app"],
    ["xmatrix://channel/abc%20d", "/app?channel=abc%20d"],
    ["xmatrix://login?token=1", "/login?token=1"],
    ["xmatrix://other", "/app"],
    ["https://example.com/connect/oauth?state=a", "/app"],
    ["not a url", "/app"],
  ]) {
    assert.equal(deepLink.deepLinkAppPath(input), expected, input);
  }

  assert.equal(loadFailure.isVisibleLoadFailure(-106, true, "https://xmatrix.sh/app"), true);
  assert.equal(loadFailure.isVisibleLoadFailure(-3, true, "https://xmatrix.sh/app"), false);
  assert.equal(loadFailure.isVisibleLoadFailure(-106, false, "https://xmatrix.sh/app"), false);
  assert.equal(loadFailure.isVisibleLoadFailure(-106, true, "data:text/html,..."), false);

  const offlineHtml = decodeURIComponent(
    loadFailure.loadFailurePage('https://xmatrix.sh/app/s/c?x="1"', true, "#f5efe5").split(",").slice(1).join(","),
  );
  assert.match(offlineHtml, /You’re offline/u);
  assert.match(offlineHtml, /Try again/u);
  assert.ok(offlineHtml.includes(JSON.stringify('https://xmatrix.sh/app/s/c?x="1"')));
  const unreachableHtml = decodeURIComponent(
    loadFailure.loadFailurePage("https://xmatrix.sh/app", false, "#f5efe5").split(",").slice(1).join(","),
  );
  assert.match(unreachableHtml, /can’t be reached/u);
});

test("notifications, media permissions, WebRTC flags, and Linux platform helpers", async () => {
  const [notif, media, webrtc, linux] = await Promise.all([
    load("./notifications.ts"),
    load("./media-permissions.ts"),
    load("./webrtc-audio-flags.ts"),
    load("./linux-platform.ts"),
  ]);

  for (const [count, expected] of [[3, "3"], [1, "1"], [99, "99"], [100, "99+"], [0, ""], [Number.NaN, ""], [-5, ""]]) {
    assert.equal(notif.dockBadgeText({ mentionCount: count }), expected);
  }

  const toast = notif.planNotification({ title: "general", body: "Yiming Hu: ping", channelId: "c-1" }, "darwin");
  assert.equal(toast.show, true);
  assert.equal(toast.canReply, true);
  assert.equal(toast.options.hasReply, true);
  assert.equal(toast.options.replyPlaceholder, "Reply");

  const broker = (request) => ({
    title: "general",
    body: "raw body",
    channelId: "c-1",
    metadata: { requestBroker: { phase: "pending", agentName: "codex", ...request } },
  });
  const cmdApproval = notif.planNotification(broker({ argv: ["git", "push", "origin", "main"] }), "darwin");
  assert.equal(cmdApproval.options.title, "Privileged command needs approval");
  assert.equal(cmdApproval.options.body, "codex requested: git push origin main");
  assert.equal(cmdApproval.canReply, false);

  const secretApproval = notif.planNotification(
    broker({ kind: "secret_add", argv: [], secretAdd: { secretRef: "api-dev-key", envName: "MODEL_API_KEY", riskLevel: "high" } }),
    "darwin",
  );
  assert.equal(secretApproval.options.title, "Secret request needs approval");
  assert.equal(secretApproval.options.body, "codex asks to add secret api-dev-key as MODEL_API_KEY");
  assert.equal(notif.planNotification({ title: "xMatrix update is ready" }, "darwin").canReply, false);
  assert.equal(notif.planNotification({ title: "general", channelId: "c-1" }, "win32").canReply, false);
  assert.equal(notif.planNotification({ body: "no title", channelId: "c-1" }, "darwin").show, false);

  const trusted = (url) => url.startsWith("https://beta.xmatrix.sh") || url.startsWith("https://xmatrix.sh");
  assert.equal(
    media.desktopPermissionDecision({ permission: "media", requestingUrl: "https://beta.xmatrix.sh/app", mediaTypes: ["audio"], isTrustedUrl: trusted }),
    "ask-macos-microphone",
  );
  assert.equal(
    media.desktopPermissionDecision({
      permission: "media",
      requestingUrl: "https://beta.xmatrix.sh/app",
      mediaTypes: ["audio", "video"],
      isTrustedUrl: trusted,
    }),
    "deny",
  );
  assert.equal(
    media.desktopPermissionDecision({ permission: "media", requestingUrl: "https://evil.example/app", mediaTypes: ["audio"], isTrustedUrl: trusted }),
    "deny",
  );
  assert.equal(
    media.desktopPermissionDecision({ permission: "notifications", requestingUrl: "https://xmatrix.sh/app", isTrustedUrl: trusted }),
    "allow",
  );
  assert.equal(
    media.desktopPermissionCheckDecision({
      permission: "media",
      requestingOrigin: "https://beta.xmatrix.sh",
      mediaType: "audio",
      isTrustedOrigin: trusted,
      macosMicrophoneStatus: "granted",
    }),
    true,
  );
  assert.equal(
    media.desktopPermissionCheckDecision({
      permission: "media",
      requestingOrigin: "https://beta.xmatrix.sh",
      mediaType: "audio",
      isTrustedOrigin: trusted,
      macosMicrophoneStatus: "denied",
    }),
    false,
  );
  assert.equal(
    media.desktopPermissionCheckDecision({
      permission: "media",
      requestingOrigin: "https://beta.xmatrix.sh",
      mediaType: "video",
      isTrustedOrigin: trusted,
      macosMicrophoneStatus: "granted",
    }),
    false,
  );
  assert.equal(
    media.desktopPermissionCheckDecision({ permission: "media", requestingOrigin: "https://evil.example", mediaType: "audio", isTrustedOrigin: trusted }),
    false,
  );

  const makeCli = (initial = {}) => {
    const values = new Map(Object.entries(initial));
    const appended = [];
    return {
      values,
      appended,
      hasSwitch: (name) => values.has(name),
      getSwitchValue: (name) => values.get(name) ?? "",
      appendSwitch(name, value = "") {
        values.set(name, value);
        appended.push([name, value]);
      },
    };
  };
  const audioCli = makeCli();
  webrtc.configureDesktopWebRtcAudioFlags(audioCli);
  assert.equal(audioCli.getSwitchValue("enable-features"), "ChromeWideEchoCancellation");
  assert.equal(audioCli.getSwitchValue("disable-features"), "WebRtcAllowInputVolumeAdjustment");

  const overrideCli = makeCli({
    "enable-features": "SomeFeature,WebRtcAllowInputVolumeAdjustment:param/1",
    "disable-features": "OtherFeature,ChromeWideEchoCancellation",
  });
  webrtc.configureDesktopWebRtcAudioFlags(overrideCli);
  assert.deepEqual(overrideCli.appended, []);

  const mergeCli = makeCli({ "enable-features": "CustomFeatureA", "disable-features": "CustomFeatureB" });
  webrtc.configureDesktopWebRtcAudioFlags(mergeCli);
  assert.equal(mergeCli.getSwitchValue("enable-features"), "CustomFeatureA,ChromeWideEchoCancellation");
  assert.equal(mergeCli.getSwitchValue("disable-features"), "CustomFeatureB,WebRtcAllowInputVolumeAdjustment");

  assert.equal(linux.configureLinuxWaylandFlags(makeCli(), { platform: "darwin", env: {} }), false);
  const linuxCli = makeCli();
  assert.equal(linux.configureLinuxWaylandFlags(linuxCli, { platform: "linux", env: {} }), true);
  assert.equal(linuxCli.getSwitchValue("ozone-platform-hint"), "auto");
  assert.equal(linux.configureLinuxWaylandFlags(makeCli(), { platform: "linux", env: { ELECTRON_OZONE_PLATFORM_HINT: "x11" } }), false);
  assert.equal(linux.configureLinuxWaylandFlags(makeCli({ "ozone-platform": "wayland" }), { platform: "linux", env: {} }), false);
  assert.equal(linux.configureLinuxWaylandFlags(makeCli({ "ozone-platform-hint": "x11" }), { platform: "linux", env: {} }), false);

  assert.equal(linux.linuxPlatformSupportsUpdateChecks({}), false);
  assert.equal(linux.linuxPlatformSupportsUpdateChecks({ APPIMAGE: "   " }), false);
  assert.equal(linux.linuxPlatformSupportsUpdateChecks({ APPIMAGE: "/home/dev/xMatrix.AppImage" }), true);
  assert.deepEqual(
    linux.stripAppImageEnv({
      PATH: "/usr/bin",
      APPIMAGE: "/home/dev/xMatrix.AppImage",
      APPDIR: "/tmp/.mount_xMatri123",
      ARGV0: "/home/dev/xMatrix.AppImage",
      OWD: "/home/dev",
      LD_LIBRARY_PATH: "/tmp/.mount_xMatri123/usr/lib:/opt/custom/lib:/tmp/.mount_xMatri123",
    }),
    { PATH: "/usr/bin", LD_LIBRARY_PATH: "/opt/custom/lib" },
  );
  assert.deepEqual(
    linux.stripAppImageEnv({ APPDIR: "/tmp/.mount_xMatri123", LD_LIBRARY_PATH: "/tmp/.mount_xMatri123/usr/lib" }),
    {},
  );
  assert.equal(linux.findColdLaunchDeepLink(["/opt/xmatrix/xmatrix", "--foo"]), null);
  assert.equal(
    linux.findColdLaunchDeepLink(["/opt/xmatrix/xmatrix", "--ozone-platform=wayland", "xmatrix://channel/abc", "xmatrix://channel/def"]),
    "xmatrix://channel/abc",
  );
  assert.equal(linux.findColdLaunchDeepLink(["xmatrix://ignored-argv0"]), null);
  assert.equal(linux.linuxSystemdUnitPath("/home/dev", {}), "/home/dev/.config/systemd/user/xmatrix-daemon.service");
  assert.equal(
    linux.linuxSystemdUnitPath("/home/dev", { XDG_CONFIG_HOME: "/home/dev/.xdg" }),
    "/home/dev/.xdg/systemd/user/xmatrix-daemon.service",
  );
  assert.deepEqual(linux.posixPsDaemonArgs(1000), ["-u", "1000", "-o", "pid=,command="]);
  assert.deepEqual(linux.posixPsDaemonArgs(0), ["-u", "0", "-o", "pid=,command="]);
  assert.deepEqual(linux.posixPsDaemonArgs(undefined), ["-axo", "pid=,command="]);
});

test("sign-in services and browser loopback authorization lifecycle", async () => {
  const [services, auth] = await Promise.all([
    load("./sign-in-services.ts"),
    load("./browser-authorization.ts"),
  ]);

  const service = services.SIGN_IN_SERVICES.appstoreconnect;
  for (const url of ["https://appstoreconnect.apple.com/login", "https://idmsa.apple.com/appleauth/auth/signin", "https://apple.com/legal"]) {
    assert.equal(services.allowedInSignIn(service, url), true, url);
  }
  for (const url of [
    "http://appstoreconnect.apple.com/",
    "https://apple.com.example.com/",
    "https://evilapple.com/",
    "https://user:pass@appstoreconnect.apple.com/",
    "javascript:alert(1)",
    "not a url",
  ]) {
    assert.equal(services.allowedInSignIn(service, url), false, url);
  }
  const { accepts } = service.probe;
  assert.equal(accepts(200, { user: { fullName: "A" }, provider: { name: "Team" } }), true);
  assert.equal(accepts(200, { user: { fullName: "A" } }), false);
  assert.equal(accepts(401, { user: {}, provider: {} }), false);
  assert.equal(accepts(200, null), false);
  assert.equal(
    services.sessionCookieHeader([
      { name: "myacinfo", value: "abc" },
      { name: "dqsid", value: "x=y" },
      { name: "bad name", value: "1" },
      { name: "empty", value: "" },
      { name: "spaced", value: "a b" },
    ]),
    "myacinfo=abc; dqsid=x=y",
  );
  assert.equal(services.signInServiceId("appstoreconnect"), "appstoreconnect");
  assert.equal(services.signInServiceId("toString"), null);
  assert.equal(services.signInServiceId(1), null);

  for (const okUrl of [
    "https://xmatrix-hub.xmatrix.sh/api/auth/app/start?provider=google",
    "https://auth.xmatrix.page/api/auth/app/start?provider=google",
    "https://hub.xmatrix.page/api/auth/app/start?provider=google",
  ]) {
    assert.equal(auth.hubSignInStartUrl(okUrl, { allowLocal: false })?.toString(), okUrl);
  }
  for (const bad of [
    "https://evil.example/api/auth/app/start",
    "http://xmatrix-hub.xmatrix.sh/api/auth/app/start",
    "https://xmatrix-hub.xmatrix.sh/other",
    "https://user@xmatrix-hub.xmatrix.sh/api/auth/app/start",
    "https://xmatrix.sh/api/auth/app/start",
    "https://xmatrix-hub.xmatrix.sh:8443/api/auth/app/start",
    "http://localhost:8787/api/auth/app/start",
    "not a url",
    42,
  ]) {
    assert.equal(auth.hubSignInStartUrl(bad, { allowLocal: false }), null, String(bad));
  }
  assert.ok(auth.hubSignInStartUrl("http://localhost:8787/api/auth/app/start", { allowLocal: true }));

  let opened;
  let answered = 0;
  const pending = auth.authorizeInBrowser(
    new URL("https://xmatrix-hub.xmatrix.sh/api/auth/app/start?state=s"),
    "redirect_uri",
    async (page) => { opened = new URL(page); },
    () => { answered += 1; },
  );
  await new Promise((r) => setTimeout(r, 50));
  const returnTo = new URL(opened.searchParams.get("redirect_uri"));
  assert.equal(returnTo.hostname, "127.0.0.1");
  assert.equal((await fetch(new URL("/elsewhere", returnTo))).status, 404);
  const landed = await fetch(`${returnTo}?code=abc&state=s`);
  assert.equal(landed.status, 200);
  assert.match(await landed.text(), /You're signed in/u);
  assert.equal(await pending, `${returnTo}?code=abc&state=s`);
  assert.equal(answered, 1);
  await assert.rejects(fetch(`${returnTo}?code=other&state=s`));

  const start = new URL("https://xmatrix-hub.xmatrix.sh/api/auth/app/start");
  const isAbort = (err) => err.name === "AbortError";
  const first = auth.authorizeInBrowser(start, "redirect_uri", async () => {}, () => {});
  const second = auth.authorizeInBrowser(start, "redirect_uri", async () => {}, () => {});
  await assert.rejects(first, isAbort);
  const unopened = auth.authorizeInBrowser(start, "redirect_uri", async () => { throw new Error("no browser"); }, () => {});
  await assert.rejects(second, isAbort);
  await assert.rejects(unopened, /no browser/u);

  for (const [query, text] of [
    ["error=sign_in_required", /isn't signed in to xMatrix/u],
    ["error=access_denied", /didn't finish/u],
  ]) {
    let pageUrl;
    const wait = auth.authorizeInBrowser(
      new URL("https://xmatrix-hub.xmatrix.sh/api/auth/app/start?session_only=1"),
      "redirect_uri",
      async (p) => { pageUrl = new URL(p); },
      () => {},
    );
    await new Promise((r) => setTimeout(r, 50));
    const body = await (await fetch(`${pageUrl.searchParams.get("redirect_uri")}?${query}&state=s`)).text();
    assert.match(body, text, query);
    if (query.startsWith("error=sign_in_required")) assert.doesNotMatch(body, /didn't finish/u);
    await wait;
  }

  let cancelUrl;
  const cancellable = auth.authorizeInBrowser(
    new URL("https://auth.xmatrix.page/api/auth/app/start?provider=google"),
    "redirect_uri",
    async (p) => { cancelUrl = new URL(p); },
    () => {},
  );
  await new Promise((r) => setTimeout(r, 50));
  const cancelReturn = new URL(cancelUrl.searchParams.get("redirect_uri"));
  auth.cancelBrowserAuthorization();
  await assert.rejects(cancellable, isAbort);
  await assert.rejects(fetch(`${cancelReturn}?code=late&state=s`));
});

test("desktop launch timing, startup deadline, and main.ts startup/secureIpc wiring", async (t) => {
  const { loadDesktopWindow, startupOrigins, DesktopLaunchClock } = await load("./desktop-launch.ts");
  t.mock.timers.enable({ apis: ["setTimeout"] });

  const slowWindow = () => {
    const win = new EventEmitter();
    win.loadURL = test.mock.fn(() => new Promise(() => {}));
    win.show = test.mock.fn(() => win.emit("show"));
    return win;
  };

  const w1 = slowWindow();
  loadDesktopWindow(w1, "https://beta.xmatrix.page/app", slowWindow());
  assert.deepEqual(w1.loadURL.mock.calls.map((c) => c.arguments), [["https://beta.xmatrix.page/app"]]);
  assert.equal(w1.show.mock.callCount(), 1);
  t.mock.timers.tick(2_000);
  w1.emit("ready-to-show");
  assert.equal(w1.show.mock.callCount(), 1);

  const w2 = slowWindow();
  loadDesktopWindow(w2, "https://xmatrix.page/app", null);
  t.mock.timers.tick(1_499);
  assert.equal(w2.show.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(w2.show.mock.callCount(), 1);
  w2.emit("ready-to-show");
  assert.equal(w2.show.mock.callCount(), 1);

  for (const event of ["ready-to-show", "show", "closed"]) {
    const w = slowWindow();
    loadDesktopWindow(w, "https://xmatrix.page/app", null);
    w.emit(event);
    const expected = event === "ready-to-show" ? 1 : 0;
    assert.equal(w.show.mock.callCount(), expected, event);
    w.emit("ready-to-show");
    t.mock.timers.tick(2_000);
    assert.equal(w.show.mock.callCount(), expected, event);
  }

  assert.deepEqual([...startupOrigins("https://beta.xmatrix.page/app")], [
    "https://beta.xmatrix.page",
    "https://hub.xmatrix.page",
    "https://auth.xmatrix.page",
  ]);
  assert.deepEqual([...startupOrigins("http://localhost:3001/app")], ["http://localhost:3001"]);
  assert.equal(startupOrigins("file:///app").size, 0);

  let now = 250;
  const clock = new DesktopLaunchClock(() => now);
  assert.ok(clock.claim(9));
  assert.equal(clock.read(9), null);
  clock.navigated();
  now = 600;
  clock.shown();
  now = 800;
  clock.shown();
  assert.deepEqual(clock.read(9), { processToNavigation: 250, windowShown: 600 });
  assert.equal(clock.claim(10), false);
  assert.equal(clock.read(10), null);
  clock.navigated();
  assert.equal(clock.read(9), null);
  assert.equal(clock.claim(11), false);

  const source = readDesktopSource("main.ts");
  const parsed = ts.createSourceFile("main.ts", source, ts.ScriptTarget.Latest, true);
  const startup = parsed.statements.find((node) => /^(?:void\s+)?app\.whenReady\(\)\.then\(/u.test(node.getText(parsed)));
  const bridge = parsed.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "secureIpc");
  const javascript = ts.transpileModule(`${bridge.getText(parsed)}\n${startup.getText(parsed)}`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;

  const makeStartupHarness = () => {
    let resolveCliContext;
    let rejectCliContext;
    const cliContext = new Promise((resolve, reject) => {
      resolveCliContext = resolve;
      rejectCliContext = reject;
    });
    const calls = [];
    let completion;
    const context = vm.createContext({
      desktopCliContextReady: Promise.resolve(),
      appIsQuitting: false,
      // oxlint-disable-next-line unicorn/no-thenable
      app: { whenReady: () => ({ then: (cb) => { completion = cb(); } }), on() {} },
      applyDesktopNativeTheme() {},
      installDesktopPermissionHandlers() {},
      refreshCliContext: () => { calls.push("cli-context-start"); return cliContext; },
      registerIpcHandlers: () => calls.push("bridge-registered"),
      createWindow: () => calls.push("window-load"),
      buildMenu() {},
      startDaemonBestEffort: async () => calls.push("daemon"),
      configureAutoUpdates: async () => null,
      powerMonitor: { on() {} },
      handleDesktopSuspend() {},
      dropStaleRendererConnections() {},
      isTrustedSender: (event) => event.trusted,
    });
    vm.runInContext(javascript, context);
    return { context, calls, completion, resolveCliContext, rejectCliContext };
  };

  const h1 = makeStartupHarness();
  assert.deepEqual(h1.calls, ["cli-context-start", "bridge-registered", "window-load"]);
  let invoked = false;
  const req1 = h1.context.secureIpc((_e, v) => { invoked = true; return v; })({ trusted: true }, 42);
  await Promise.resolve();
  assert.equal(invoked, false);
  h1.resolveCliContext();
  await h1.completion;
  assert.equal(await req1, 42);
  assert.deepEqual(h1.calls.slice(3), ["daemon"]);

  const h2 = makeStartupHarness();
  let untrustedCalls = 0;
  const handler = h2.context.secureIpc(() => { untrustedCalls += 1; });
  await assert.rejects(handler({ trusted: false }), /Untrusted/);
  const ev = { trusted: true };
  const pendingReq = handler(ev);
  ev.trusted = false;
  h2.resolveCliContext();
  await assert.rejects(pendingReq, /Untrusted/);
  await h2.completion;
  assert.equal(untrustedCalls, 0);

  const h3 = makeStartupHarness();
  const req3 = h3.context.secureIpc(() => assert.fail("must not run"))({ trusted: true });
  const checks = [assert.rejects(req3, /cli context failure/), assert.rejects(h3.completion, /cli context failure/)];
  h3.rejectCliContext(new Error("cli context failure"));
  await Promise.all(checks);
  assert.equal(h3.calls.includes("daemon"), false);

  const h4 = makeStartupHarness();
  h4.context.appIsQuitting = true;
  h4.resolveCliContext();
  await h4.completion;
  assert.deepEqual(h4.calls, ["cli-context-start", "bridge-registered", "window-load"]);

  assert.equal(/^\s*import\s+(?!type\b).*["']electron-updater["']/m.test(source), false);
  assert.equal(/^\s*import\s+(?!type\b).*["']\.\/updater-module["']/m.test(source), false);
  const autoUpdaterSource = readDesktopSource("auto-updater.ts");
  assert.equal(/^\s*import\s+(?!type\b).*["']electron-updater["']/m.test(autoUpdaterSource), false);
  assert.equal(autoUpdaterSource.includes('require("./updater-module")'), true);
  assert.equal(source.includes("--xmatrix-app-version="), true);
  const preloadSource = readDesktopSource("preload.ts");
  assert.equal(preloadSource.includes("--xmatrix-app-version="), true);
  assert.equal(preloadSource.includes("version: appVersion"), true);
});
