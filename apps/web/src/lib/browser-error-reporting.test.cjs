const assert = require("node:assert/strict");
const test = require("node:test");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createBrowserErrorReporting, isSignedInAppRoute } = require("./browser-error-reporting.ts");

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
  error.stack = `TypeError: ${SENTINEL}\n    at renderChannel (https://xmatrix.sh/_next/static/chunks/app/page.js:12:34)`;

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
  assert.equal(captured.hint.captureContext.extra.script, "https://xmatrix.sh/_next/static/chunks/app/page.js");
  assert.ok(!JSON.stringify(captured.hint).includes("SENTINEL"));

  // Verify beforeSend preserves tags, mechanism, extra, debug_meta and strips error message text.
  const processed = await sentry.state.initOptions.beforeSend({
    event_id: ref1,
    platform: "javascript",
    level: "error",
    release: "xmatrix-v4.16.1-beta.423",
    debug_meta: { images: [{ type: "sourcemap", code_file: "https://xmatrix.sh/_next/static/chunks/app/page.js", debug_id: "dbg-1" }] },
    tags: { component: "web", ...captured.hint.captureContext.tags },
    extra: { ...captured.hint.captureContext.extra },
    exception: {
      values: [{
        type: "TypeError",
        value: SENTINEL,
        mechanism: captured.hint.mechanism,
        stacktrace: {
          frames: [{
            filename: "https://xmatrix.sh/_next/static/chunks/app/page.js",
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

  const brokenSentry = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => true,
    maySendNow: async () => true,
    target: createFakeEventTarget(),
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
  target.emit("error", { error: earlyErr, filename: "https://xmatrix.sh/_next/static/chunks/app.js", lineno: 7, colno: 2 });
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
