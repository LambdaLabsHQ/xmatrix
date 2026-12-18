const assert = require("node:assert/strict");
const test = require("node:test");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  createBrowserErrorReporting,
  isSignedInAppRoute,
  probeVersionedResourceAsset,
} = require("./browser-error-reporting.ts");

const SENTINEL = "SENTINEL private channel message text";

function createFakeEventTarget() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn, capture = false) {
      const key = `${type}:${Boolean(capture)}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(fn);
    },
    removeEventListener(type, fn, capture = false) {
      listeners.get(`${type}:${Boolean(capture)}`)?.delete(fn);
    },
    emit(type, event, capture = false) {
      for (const fn of Array.from(listeners.get(`${type}:${Boolean(capture)}`) ?? [])) {
        fn(event);
      }
    },
  };
}

function createFakeSentry({ eventId = "abcdef0123456789abcdef0123456789" } = {}) {
  const state = { initOptions: null, captured: [] };
  const sdk = {
    init(options) {
      state.initOptions = options;
    },
    captureException(error, hint) {
      state.captured.push({ error, hint });
      return eventId;
    },
  };
  return { state, module: sdk };
}

function createSignedInReporting(overrides = {}) {
  return createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => true,
    maySendNow: async () => true,
    target: createFakeEventTarget(),
    ...overrides,
  });
}

test("isSignedInAppRoute matches only /app and /app/*", () => {
  assert.equal(isSignedInAppRoute("/app"), true);
  assert.equal(isSignedInAppRoute("/app/space-1/channels/chan-2"), true);
  assert.equal(isSignedInAppRoute("/"), false);
  assert.equal(isSignedInAppRoute("/privacy"), false);
  assert.equal(isSignedInAppRoute("/apple"), false);
});

test("reportScreenRenderError reports route and global crashes via browser Sentry with privacy-scrubbed beforeSend", async () => {
  const target = createFakeEventTarget();
  const sentry = createFakeSentry({ eventId: "11112222333344445555666677778888" });
  let fallbackCalls = 0;
  let loadCalls = 0;

  const reporting = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    release: () => "xmatrix-v4.16.1-beta.423",
    isSignedInRoute: () => true,
    maySendNow: async () => true,
    target,
    loadSentry: async () => {
      loadCalls += 1;
      return sentry.module;
    },
    reportFallbackDefect: async () => {
      fallbackCalls += 1;
      return "fallback-ref";
    },
  });

  const error = Object.assign(new TypeError(SENTINEL), { digest: "NEXT_DIGEST_42" });
  error.stack = `TypeError: ${SENTINEL}\n    at renderChannel (https://xmatrix.sh/assets/chunks/app/page.js:12:34)`;

  // Simulate React StrictMode double-invocation with the same Error instance.
  const [ref1, ref2] = await Promise.all([
    reporting.reportScreenRenderError(error, { boundary: "route" }),
    reporting.reportScreenRenderError(error, { boundary: "route" }),
  ]);
  assert.equal(ref1, "11112222333344445555666677778888");
  assert.equal(ref2, "11112222333344445555666677778888");
  assert.equal(loadCalls, 1);
  assert.equal(fallbackCalls, 0);
  assert.equal(sentry.state.captured.length, 1);

  const captured = sentry.state.captured[0];
  assert.equal(captured.error, error);
  assert.deepEqual(captured.hint.mechanism, { type: "react.error_boundary", handled: true });
  assert.deepEqual(captured.hint.captureContext.tags, { operation: "screen.route_error" });
  assert.equal(captured.hint.captureContext.extra.boundary, "route");
  assert.equal(captured.hint.captureContext.extra.hasDigest, true);
  assert.equal(captured.hint.captureContext.extra.digest, "NEXT_DIGEST_42");
  assert.equal(captured.hint.captureContext.extra.script, "https://xmatrix.sh/assets/chunks/app/page.js");
  assert.ok(!JSON.stringify(captured.hint).includes("SENTINEL"));

  // Verify beforeSend preserves tags, mechanism, extra, debug_meta and strips error message text.
  const processed = await sentry.state.initOptions.beforeSend({
    event_id: ref1,
    platform: "javascript",
    level: "error",
    release: "xmatrix-v4.16.1-beta.423",
    debug_meta: { images: [{ type: "sourcemap", code_file: "https://xmatrix.sh/assets/chunks/app/page.js", debug_id: "dbg-1" }] },
    tags: { component: "web", ...captured.hint.captureContext.tags },
    extra: { ...captured.hint.captureContext.extra },
    exception: {
      values: [{
        type: "TypeError",
        value: SENTINEL,
        mechanism: captured.hint.mechanism,
        stacktrace: {
          frames: [{
            filename: "https://xmatrix.sh/assets/chunks/app/page.js",
            function: "renderChannel",
            lineno: 12,
            colno: 34,
          }],
        },
      }],
    },
  }, { originalException: error });

  assert.ok(processed);
  assert.ok(!JSON.stringify(processed).includes("SENTINEL"));
  assert.deepEqual(processed.tags, { component: "web", operation: "screen.route_error" });
  assert.equal(processed.exception.values[0].mechanism.type, "react.error_boundary");
  assert.equal(processed.exception.values[0].mechanism.handled, true);
  assert.equal(processed.extra.boundary, "route");
  assert.equal(processed.extra.digest, "NEXT_DIGEST_42");
  assert.equal(processed.debug_meta.images[0].debug_id, "dbg-1");

  // Global error boundary tags operation as screen.global_error.
  const globalErr = new RangeError("global crash");
  await reporting.reportScreenRenderError(globalErr, { boundary: "global" });
  assert.equal(sentry.state.captured.length, 2);
  assert.deepEqual(sentry.state.captured[1].hint.captureContext.tags, { operation: "screen.global_error" });
  assert.equal(sentry.state.captured[1].hint.captureContext.extra.boundary, "global");
});

test("reportScreenRenderError skips stale builds, browser notices, and unconsented sessions", async () => {
  const target = createFakeEventTarget();
  let loadCalls = 0;
  let fallbackCalls = 0;
  let allowed = false;

  const reporting = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => true,
    maySendNow: async () => allowed,
    target,
    loadSentry: async () => {
      loadCalls += 1;
      return createFakeSentry().module;
    },
    reportFallbackDefect: async () => {
      fallbackCalls += 1;
      return "fallback-ref";
    },
  });

  const stale = Object.assign(new Error("Loading chunk 925 failed."), { name: "ChunkLoadError" });
  assert.equal(await reporting.reportScreenRenderError(stale), null);
  assert.equal(await reporting.reportScreenRenderError(new Error("ResizeObserver loop limit exceeded")), null);

  const realCrash = new TypeError("boom");
  assert.equal(await reporting.reportScreenRenderError(realCrash), null);
  assert.equal(loadCalls, 0);
  assert.equal(fallbackCalls, 0);

  // If consent becomes allowed later, the same Error can be reported without stale dedupe.
  allowed = true;
  assert.equal(await reporting.reportScreenRenderError(realCrash), "abcdef0123456789abcdef0123456789");
  assert.equal(loadCalls, 1);
});

test("reportScreenRenderError falls back to /api/client-defects outside /app or when browser Sentry fails to load", async () => {
  const target = createFakeEventTarget();
  let sentryLoads = 0;
  const fallbackErrors = [];

  const nonApp = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => false,
    maySendNow: async () => true,
    target,
    loadSentry: async () => {
      sentryLoads += 1;
      return createFakeSentry().module;
    },
    reportFallbackDefect: async (error) => {
      fallbackErrors.push(error);
      return "worker-ref-non-app";
    },
  });

  const nonAppErr = new Error("billing crash");
  assert.equal(await nonApp.reportScreenRenderError(nonAppErr), "worker-ref-non-app");
  assert.equal(sentryLoads, 0, "non-/app routes never load @sentry/browser");
  assert.deepEqual(fallbackErrors, [nonAppErr]);

  const brokenSentry = createSignedInReporting({
    loadSentry: async () => {
      throw new Error("chunk blocked");
    },
    reportFallbackDefect: async (error) => {
      fallbackErrors.push(error);
      return "worker-ref-fallback";
    },
  });

  const appErr = new TypeError("editor crash");
  assert.equal(await brokenSentry.reportScreenRenderError(appErr), "worker-ref-fallback");
  assert.equal(fallbackErrors.at(-1), appErr);
});

test("init buffers early boot errors on /app before consent resolves and drains them once enabled", async () => {
  const target = createFakeEventTarget();
  const sentry = createFakeSentry();
  const subscribers = new Set();
  let enabled = false;
  let idleCallback = null;
  let loadCalls = 0;

  const reporting = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => true,
    isEnabled: () => enabled,
    maySendNow: async () => enabled,
    subscribePreference: (fn) => {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    target,
    scheduleIdle: (cb) => {
      idleCallback = cb;
    },
    loadSentry: async () => {
      loadCalls += 1;
      return sentry.module;
    },
  });

  reporting.init();
  assert.equal(loadCalls, 0, "does not load Sentry while consent is pending");
  assert.equal(idleCallback, null);

  // Uncaught errors during boot before /api/me/diagnostics returns are held locally.
  const earlyErr = new TypeError("boot failure");
  const earlyRej = new DOMException("timed out", "TimeoutError");
  target.emit("error", { error: earlyErr, filename: "https://xmatrix.sh/assets/chunks/app.js", lineno: 7, colno: 2 });
  target.emit("unhandledrejection", { reason: earlyRej });
  assert.equal(loadCalls, 0);

  // Consent resolves as enabled -> schedules idle load -> drains buffered errors.
  enabled = true;
  for (const fn of subscribers) fn();
  assert.equal(typeof idleCallback, "function");
  idleCallback();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(loadCalls, 1);
  assert.equal(sentry.state.captured.length, 2);
  assert.equal(sentry.state.captured[0].error, earlyErr);
  assert.deepEqual(sentry.state.captured[0].hint.mechanism, { type: "onerror", handled: false });
  assert.equal(sentry.state.captured[1].error, earlyRej);
  assert.deepEqual(sentry.state.captured[1].hint.mechanism, { type: "onunhandledrejection", handled: false });
});

test("Dedupe integration bypasses explicit react.error_boundary reports while still deduping global errors", async () => {
  const { dedupeIntegration } = require("@sentry/browser");
  const sentry = createFakeSentry();
  const reporting = createSignedInReporting({
    loadSentry: async () => sentry.module,
  });

  await reporting.ensureBrowserSentry();
  const wrapped = sentry.state.initOptions.integrations([
    { name: "Breadcrumbs" },
    { name: "Console" },
    dedupeIntegration(),
    { name: "GlobalHandlers" },
  ]);
  assert.deepEqual(wrapped.map((i) => i.name), ["Dedupe", "GlobalHandlers"]);
  const dedupe = wrapped.find((i) => i.name === "Dedupe");

  const makeBoundaryEvent = (id) => ({
    event_id: id,
    exception: {
      values: [{
        type: "ReferenceError",
        value: "Cannot access 'view' before initialization",
        mechanism: { type: "react.error_boundary", handled: true },
        stacktrace: { frames: [{ filename: "live-block-editor.tsx", function: "isImeBusy", lineno: 1240, colno: 25 }] },
      }],
    },
  });

  // First and repeated identical screen crashes in the same tab (e.g. after "Try again") must both pass through.
  assert.equal(dedupe.processEvent(makeBoundaryEvent("evt-1"), {}, {})?.event_id, "evt-1");
  assert.equal(dedupe.processEvent(makeBoundaryEvent("evt-2"), {}, {})?.event_id, "evt-2");

  // Non-boundary global errors still deduplicate consecutively.
  const makeGlobalEvent = (id) => ({
    event_id: id,
    exception: {
      values: [{
        type: "TypeError",
        value: "noisy loop",
        mechanism: { type: "onerror", handled: false },
        stacktrace: { frames: [{ filename: "app.js", function: "tick", lineno: 10, colno: 5 }] },
      }],
    },
  });
  assert.equal(dedupe.processEvent(makeGlobalEvent("g-1"), {}, {})?.event_id, "g-1");
  assert.equal(dedupe.processEvent(makeGlobalEvent("g-2"), {}, {}), null);
});

test("reportScreenRenderError verifies delivery, falls back on transport/silent drop, and honors policy drops", async () => {
  const createDeliverySentry = (behavior) => {
    let seq = 0;
    const hooks = new Map();
    const initState = { options: null };
    const emit = (name, ...args) => {
      for (const fn of hooks.get(name) ?? []) fn(...args);
    };
    let inFlight = Promise.resolve();
    const client = {
      on(name, fn) {
        if (!hooks.has(name)) hooks.set(name, new Set());
        hooks.get(name).add(fn);
        return () => hooks.get(name)?.delete(fn);
      },
    };
    const sdk = {
      init(options) {
        initState.options = options;
      },
      getClient() {
        return client;
      },
      captureException(error, hint) {
        seq += 1;
        const eventId = `evt0000000000000000000000000000${seq}`.slice(0, 32);
        const mode = behavior(error, eventId, hint);
        if (mode === "silent-drop") return eventId;
        const event = {
          event_id: eventId,
          platform: "javascript",
          level: "error",
          tags: { component: "web", ...hint?.captureContext?.tags },
          extra: { ...hint?.captureContext?.extra },
          exception: {
            values: [{
              type: error.name,
              value: error.message,
              mechanism: hint?.mechanism,
              stacktrace: { frames: [{ filename: "https://xmatrix.sh/assets/chunks/app.js", function: "render", lineno: 1, colno: 1 }] },
            }],
          },
        };
        inFlight = Promise.resolve(initState.options.beforeSend(event, { originalException: error })).then((processed) => {
          if (!processed) return;
          if (mode === "ok") emit("afterSendEvent", processed, { statusCode: 200 });
          else if (mode === "blocked") emit("afterSendEvent", processed, {});
          else if (mode === "rate-limited") emit("afterSendEvent", processed, { statusCode: 429 });
        });
        return eventId;
      },
      async flush() {
        await inFlight;
        return true;
      },
    };
    return { module: sdk, initState, emit };
  };

  let maySend = true;
  let fallbackCount = 0;
  let mode = "ok";
  const delivery = createDeliverySentry(() => mode);
  const reporting = createSignedInReporting({
    maySendNow: async () => maySend,
    deliveryTimeoutMs: 200,
    loadSentry: async () => delivery.module,
    reportFallbackDefect: async () => {
      fallbackCount += 1;
      return `worker-fallback-${fallbackCount}`;
    },
  });

  // 1. Confirmed 200 delivery returns Sentry eventId without calling fallback.
  mode = "ok";
  const refOk = await reporting.reportScreenRenderError(new ReferenceError("tdz"));
  assert.equal(refOk, "evt00000000000000000000000000001");
  assert.equal(fallbackCount, 0);

  // 2. Transport blocked (adblocker/network error -> empty sendResponse) falls back to /api/client-defects.
  mode = "blocked";
  const refBlocked = await reporting.reportScreenRenderError(new ReferenceError("blocked"));
  assert.equal(refBlocked, "worker-fallback-1");
  assert.equal(fallbackCount, 1);

  // 3. Non-2xx response (429) falls back to /api/client-defects.
  mode = "rate-limited";
  const ref429 = await reporting.reportScreenRenderError(new ReferenceError("rate-limited"));
  assert.equal(ref429, "worker-fallback-2");
  assert.equal(fallbackCount, 2);

  // 4. Silent SDK drop (e.g. event processor dropped before beforeSend) falls back instead of showing a phantom id.
  mode = "silent-drop";
  const refDropped = await reporting.reportScreenRenderError(new ReferenceError("silent-drop"));
  assert.equal(refDropped, "worker-fallback-3");
  assert.equal(fallbackCount, 3);

  // 5. Consent turned off during beforeSend (policy drop) returns null and never bypasses consent via fallback.
  mode = "ok";
  let calls = 0;
  const policyReporting = createSignedInReporting({
    maySendNow: async () => {
      calls += 1;
      return calls === 1;
    },
    deliveryTimeoutMs: 200,
    loadSentry: async () => createDeliverySentry(() => "ok").module,
    reportFallbackDefect: async () => {
      fallbackCount += 1;
      return "should-not-run";
    },
  });
  assert.equal(await policyReporting.reportScreenRenderError(new TypeError("revoked mid-flight")), null);
  assert.equal(fallbackCount, 3);

  // 6. If GlobalHandlers already captured & delivered the exact same Error instance, reuse its real eventId.
  const sharedErr = new TypeError("already captured by window.onerror");
  const priorEvent = {
    event_id: "99998888777766665555444433332222",
    platform: "javascript",
    level: "error",
    exception: { values: [{ type: "TypeError", value: sharedErr.message }] },
  };
  const processedPrior = await delivery.initState.options.beforeSend(priorEvent, { originalException: sharedErr });
  assert.ok(processedPrior);
  delivery.emit("afterSendEvent", processedPrior, { statusCode: 200 });
  mode = "silent-drop";
  const reusedRef = await reporting.reportScreenRenderError(sharedErr);
  assert.equal(reusedRef, "99998888777766665555444433332222");
  assert.equal(fallbackCount, 3);
});

test("captures first-party script/link resource load errors and SW_ERROR relays through privacy-safe clientErrorReport", async () => {
  const target = createFakeEventTarget();
  const swTarget = createFakeEventTarget();
  const sentry = createFakeSentry({ eventId: "aaaa1111bbbb2222cccc3333dddd4444" });
  let clock = 100_000;
  const reporting = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    release: () => "xmatrix-v4.16.1-beta.500",
    isSignedInRoute: () => true,
    isEnabled: () => true,
    maySendNow: async () => true,
    now: () => clock,
    origin: () => "https://xmatrix.sh",
    isOnline: () => true,
    target,
    serviceWorkerTarget: swTarget,
    scheduleIdle: () => {},
    loadSentry: async () => sentry.module,
  });

  reporting.init();

  // First-party script failure before Sentry finishes loading is held and flushed cleanly.
  target.emit("error", { target: { tagName: "SCRIPT", src: "https://xmatrix.sh/assets/chunks/app-1234.js?token=secret" } }, true);
  // Duplicate within 60s cooldown is throttled; third-party script is ignored.
  target.emit("error", { target: { tagName: "SCRIPT", src: "https://xmatrix.sh/assets/chunks/app-1234.js?token=other" } }, true);
  target.emit("error", { target: { tagName: "SCRIPT", src: "https://cdn.thirdparty.example/widget.js" } }, true);

  await reporting.ensureBrowserSentry();
  assert.equal(sentry.state.captured.length, 1);
  const first = sentry.state.captured[0];
  assert.equal(first.error.name, "ResourceLoadError");
  assert.equal(first.error.code, "resource_script_load_failed");
  assert.equal(first.hint.captureContext.tags.operation, "resource.load");
  assert.equal(first.hint.captureContext.extra.script, "https://xmatrix.sh/assets/chunks/app-1234.js");
  assert.equal(first.hint.captureContext.extra.resourceTag, "SCRIPT");

  // Service Worker error relay respects beforeSend/clientErrorReport and redacts /app/* paths.
  const swRef = await reporting.reportServiceWorkerError({
    kind: "static_asset_fetch_failed",
    path: "/assets/chunks/broken-1234.js?secret=1",
  });
  assert.equal(swRef, "aaaa1111bbbb2222cccc3333dddd4444");
  assert.equal(sentry.state.captured.length, 2);
  const swCap = sentry.state.captured[1];
  assert.equal(swCap.error.name, "ServiceWorkerError");
  assert.equal(swCap.error.code, "static_asset_fetch_failed");
  const processedSw = await sentry.state.initOptions.beforeSend({
    event_id: swRef,
    platform: "javascript",
    level: "error",
    tags: { component: "web", ...swCap.hint.captureContext.tags },
    extra: { ...swCap.hint.captureContext.extra },
    exception: { values: [{ type: swCap.error.name, value: "should-be-replaced-by-code" }] },
  }, { originalException: swCap.error });
  assert.ok(processedSw);
  assert.equal(processedSw.exception.values[0].type, "ServiceWorkerError");
  assert.equal(processedSw.exception.values[0].value, "static_asset_fetch_failed");
  assert.equal(processedSw.tags.operation, "sw.fetch");
  assert.equal(processedSw.extra.script, "/assets/chunks/broken-1234.js");

  // Resource error after Sentry has loaded is captured immediately once cooldown advances.
  clock += 61_000;
  target.emit("error", { target: { tagName: "LINK", href: "https://xmatrix.sh/assets/css/main-9999.css" } }, true);
  assert.equal(sentry.state.captured.length, 3);
  assert.equal(sentry.state.captured[2].error.code, "resource_link_load_failed");

  // SW_ERROR message posted to navigator.serviceWorker is also relayed cleanly.
  swTarget.emit("message", { data: { type: "SW_ERROR", kind: "shell_navigation_failed", path: "/app" } }, false);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(sentry.state.captured.length, 4);
  assert.equal(sentry.state.captured[3].error.code, "shell_navigation_failed");
});

test("ResourceLoadError suppresses stale-build /assets/ 404s, pagehide aborts, and network drops while keeping live-build defects (XMATRIX-WEB-1M)", async () => {
  const buildEvent = (captured) => ({
    event_id: "11223344556677889900aabbccddeeff",
    platform: "javascript",
    level: "error",
    tags: { component: "web", ...captured.hint.captureContext.tags },
    extra: { ...captured.hint.captureContext.extra },
    exception: { values: [{ type: captured.error.name, value: "should-be-replaced-by-code" }] },
  });

  const setup = async (overrides) => {
    const target = createFakeEventTarget();
    const sentry = createFakeSentry();
    const reporting = createSignedInReporting({
      isEnabled: () => true,
      origin: () => "https://beta.xmatrix.page",
      isOnline: () => true,
      target,
      scheduleIdle: () => {},
      loadSentry: async () => sentry.module,
      ...overrides,
    });
    reporting.init();
    await reporting.ensureBrowserSentry();
    return { target, sentry };
  };

  // 1. Stale build drops /assets/ chunk/css errors and caches stale confirmation; non-static script still reports.
  {
    let checkCalls = 0;
    const { target, sentry } = await setup({
      release: () => "xmatrix-v5.1.7-beta.18",
      buildId: () => "old-build-id",
      checkLiveBuild: async () => {
        checkCalls += 1;
        return { status: "stale" };
      },
    });

    target.emit("error", { target: { tagName: "SCRIPT", src: "https://beta.xmatrix.page/assets/chunks/old-1234.js" } }, true);
    target.emit("error", { target: { tagName: "LINK", href: "https://beta.xmatrix.page/assets/css/old-5678.css" } }, true);
    target.emit("error", { target: { tagName: "SCRIPT", src: "https://beta.xmatrix.page/unversioned.js" } }, true);
    assert.equal(sentry.state.captured.length, 3);

    const droppedScript = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[0]),
      { originalException: sentry.state.captured[0].error },
    );
    const droppedCss = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[1]),
      { originalException: sentry.state.captured[1].error },
    );
    const keptOther = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[2]),
      { originalException: sentry.state.captured[2].error },
    );
    assert.equal(droppedScript, null);
    assert.equal(droppedCss, null);
    assert.equal(checkCalls, 1, "confirmed stale build is memoized for the tab");
    assert.ok(keptOther);
    assert.equal(keptOther.extra.buildCheck, "stale");
    assert.equal(keptOther.extra.script, "https://beta.xmatrix.page/unversioned.js");
  }

  // 2. Live build probes versioned /assets/ directly: genuine 404/5xx/bad_mime keep with assetCheck facts; HTTP 5xx on web-build attaches buildCheckStatus; network drop drops.
  {
    let clock = 200_000;
    let nextResult = { status: "current" };
    let nextAssetResult = { status: "http_error", httpStatus: 404 };
    const { target, sentry } = await setup({
      buildId: () => "live-build-id",
      checkLiveBuild: async () => nextResult,
      probeResourceAsset: async () => nextAssetResult,
      now: () => clock,
    });

    target.emit("error", { target: { tagName: "SCRIPT", src: "https://beta.xmatrix.page/assets/chunks/live-1.js" } }, true);
    const keptCurrent = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[0]),
      { originalException: sentry.state.captured[0].error },
    );
    assert.ok(keptCurrent);
    assert.equal(keptCurrent.extra.buildCheck, "current");
    assert.equal(keptCurrent.extra.assetCheck, "http_error");
    assert.equal(keptCurrent.extra.assetCheckStatus, 404);
    assert.equal(keptCurrent.extra.script, "https://beta.xmatrix.page/assets/chunks/live-1.js");

    clock += 15_000;
    nextResult = { status: "http_error", httpStatus: 503 };
    target.emit("error", { target: { tagName: "SCRIPT", src: "https://beta.xmatrix.page/assets/chunks/live-2.js" } }, true);
    const keptHttpError = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[1]),
      { originalException: sentry.state.captured[1].error },
    );
    assert.ok(keptHttpError);
    assert.equal(keptHttpError.extra.buildCheck, "http_error");
    assert.equal(keptHttpError.extra.buildCheckStatus, 503);

    clock += 15_000;
    nextResult = { status: "network_error" };
    target.emit("error", { target: { tagName: "SCRIPT", src: "https://beta.xmatrix.page/assets/chunks/live-3.js" } }, true);
    const droppedNetwork = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[2]),
      { originalException: sentry.state.captured[2].error },
    );
    assert.equal(droppedNetwork, null);

    // pagehide suppresses unload-aborted loads; pageshow re-enables (bfcache).
    target.emit("pagehide", {}, false);
    target.emit("error", { target: { tagName: "SCRIPT", src: "https://beta.xmatrix.page/assets/chunks/unloading.js" } }, true);
    assert.equal(sentry.state.captured.length, 3, "resource error during pagehide is ignored");

    target.emit("pageshow", {}, false);
    target.emit("error", { target: { tagName: "SCRIPT", src: "https://beta.xmatrix.page/assets/chunks/after-pageshow.js" } }, true);
    assert.equal(sentry.state.captured.length, 4, "pageshow restores resource error capture");
  }

  // 3. Asset probe suppresses transient transport/preload aborts (HEAD 200 JS/CSS) and split-version rollout 404s, while keeping bad_mime defects (XMATRIX-WEB-1R).
  {
    let clock = 500_000;
    let buildCalls = 0;
    let probeCalls = 0;
    let nextAssetResult = { status: "ok" };
    const { target, sentry } = await setup({
      buildId: () => "beta-21-sha",
      checkLiveBuild: async () => {
        buildCalls += 1;
        return { status: "current" };
      },
      probeResourceAsset: async () => {
        probeCalls += 1;
        return nextAssetResult;
      },
      now: () => clock,
    });

    // Transient drop (e.g. iOS resume / canceled modulepreload): asset is live (200 JS) -> dropped.
    target.emit("error", { target: { tagName: "LINK", href: "https://beta.xmatrix.page/assets/pages-view-Bibsql3x.js" } }, true);
    const droppedTransient = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[0]),
      { originalException: sentry.state.captured[0].error },
    );
    assert.equal(droppedTransient, null);
    assert.equal(probeCalls, 1);

    // Bad MIME (e.g. SPA HTML fallback for JS chunk) -> kept with assetCheck=bad_mime.
    nextAssetResult = { status: "bad_mime", httpStatus: 200 };
    target.emit("error", { target: { tagName: "LINK", href: "https://beta.xmatrix.page/assets/broken-mime-1234.js" } }, true);
    const keptBadMime = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[1]),
      { originalException: sentry.state.captured[1].error },
    );
    assert.ok(keptBadMime);
    assert.equal(keptBadMime.extra.buildCheck, "current");
    assert.equal(keptBadMime.extra.assetCheck, "bad_mime");
    assert.equal(keptBadMime.extra.assetCheckStatus, 200);

    // Split-version rollout: /api/web-build hit old isolate (current), but HEAD on asset hit new isolate (404 + new build header -> stale).
    // Stale confirmation is memoized so subsequent versioned asset errors drop without re-probing.
    clock += 15_000;
    nextAssetResult = { status: "stale" };
    target.emit("error", { target: { tagName: "LINK", href: "https://beta.xmatrix.page/assets/split-old-1.js" } }, true);
    const droppedSplit = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[2]),
      { originalException: sentry.state.captured[2].error },
    );
    assert.equal(droppedSplit, null);

    const buildCallsBeforeMemo = buildCalls;
    const probeCallsBeforeMemo = probeCalls;
    target.emit("error", { target: { tagName: "LINK", href: "https://beta.xmatrix.page/assets/split-old-2.js" } }, true);
    const droppedMemoized = await sentry.state.initOptions.beforeSend(
      buildEvent(sentry.state.captured[3]),
      { originalException: sentry.state.captured[3].error },
    );
    assert.equal(droppedMemoized, null);
    assert.equal(buildCalls, buildCallsBeforeMemo, "atomic stale proof from asset probe memoizes stale build");
    assert.equal(probeCalls, probeCallsBeforeMemo, "subsequent versioned asset errors drop before re-probing");
  }
});

test("probeVersionedResourceAsset classifies HEAD 200, bad MIME, split-version 404, same-build 404, 5xx, and network errors (XMATRIX-WEB-1R)", async () => {
  const seen = [];
  const makeFetch = (impl) => async (url, init) => {
    seen.push({ url, init });
    return impl(url, init);
  };

  assert.deepEqual(
    await probeVersionedResourceAsset(
      "https://beta.xmatrix.page/assets/pages-view-Bibsql3x.js",
      "build-21",
      makeFetch(() => new Response(null, { status: 200, headers: { "content-type": "text/javascript; charset=utf-8" } })),
    ),
    { status: "ok" },
  );
  assert.equal(seen[0].init.method, "HEAD");
  assert.equal(seen[0].init.cache, "no-store");
  assert.equal(seen[0].init.credentials, "same-origin");

  assert.deepEqual(
    await probeVersionedResourceAsset(
      "https://beta.xmatrix.page/assets/styles-abc12345.css",
      "build-21",
      makeFetch(() => new Response(null, { status: 200, headers: { "content-type": "text/css" } })),
    ),
    { status: "ok" },
  );

  assert.deepEqual(
    await probeVersionedResourceAsset(
      "https://beta.xmatrix.page/assets/pages-view-Bibsql3x.js",
      "build-21",
      makeFetch(() => new Response(null, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } })),
    ),
    { status: "bad_mime", httpStatus: 200 },
  );

  assert.deepEqual(
    await probeVersionedResourceAsset(
      "https://beta.xmatrix.page/assets/pages-view-Bibsql3x.js",
      "build-21",
      makeFetch(() => new Response(null, { status: 404, headers: { "x-xmatrix-build-id": "build-22" } })),
    ),
    { status: "stale" },
  );

  assert.deepEqual(
    await probeVersionedResourceAsset(
      "https://beta.xmatrix.page/assets/pages-view-Bibsql3x.js",
      "build-21",
      makeFetch(() => new Response(null, { status: 404, headers: { "x-xmatrix-build-id": "build-21" } })),
    ),
    { status: "http_error", httpStatus: 404 },
  );

  assert.deepEqual(
    await probeVersionedResourceAsset(
      "https://beta.xmatrix.page/assets/pages-view-Bibsql3x.js",
      "build-21",
      makeFetch(() => new Response(null, { status: 503 })),
    ),
    { status: "http_error", httpStatus: 503 },
  );

  assert.deepEqual(
    await probeVersionedResourceAsset(
      "https://beta.xmatrix.page/assets/pages-view-Bibsql3x.js",
      "build-21",
      makeFetch(() => { throw new TypeError("Load failed"); }),
    ),
    { status: "network_error" },
  );
});
