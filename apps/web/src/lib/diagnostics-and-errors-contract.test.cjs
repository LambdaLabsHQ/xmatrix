"use strict";

const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const test = require("node:test");
const { dedupeIntegration } = require("@sentry/browser");
const { QueryClient } = require("@tanstack/react-query");
const { parseClientDefectReport } = require("@xmatrix/protocol");
const { createMemoryStorage, patchGlobals } = require("./test-fixtures.cjs");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  createBrowserErrorReporting,
  isSignedInAppRoute,
  probeVersionedResourceAsset,
} = require("./browser-error-reporting.ts");
const { reportClientDefect, reportClientDefectWithReference } = require("./client-defect-report.ts");
const { reportDesktopDaemonFailure } = require("./desktop-daemon-failure-report.ts");
const { capturedDiagnosticPosts } = require("./diagnostic-posts-test-capture.cjs");
const {
  LEGACY_DIAGNOSTICS_STORAGE_KEY,
  chooseDiagnostics,
  configureDiagnosticsConsent,
  currentDiagnosticsDecision,
  diagnosticsMaySendNow,
  diagnosticsPromptDismissed,
  dismissDiagnosticsPrompt,
} = require("./diagnostics-preference.ts");
const {
  earlyScriptLocation,
  isAppShellRouteLocation,
  isBrowserNotice,
  isBrowserNoticeReport,
  isClientDisconnect,
  isStaleBuild,
  onErrorEventFacts,
  redactAppShellLocation,
  rejectionEventFacts,
  screenFailureEventFacts,
} = require("./error-noise.ts");
const { buildErrorSignInHref, triggerErrorSignIn } = require("./error-sign-in.ts");
const {
  buildTracedLineRows,
  extractOwnedCardCandidates,
  formatInlineTraceSummary,
  lineRangeOffsets,
  matchOwnedCardForRequest,
  splitHighlightedHtmlLines,
  summarizeTraceHeader,
} = require("./norn-trace-lines.ts");
const { recordOnboardingStep } = require("./onboarding-funnel.ts");
const {
  XMatrixApiError,
  errorFromResponse,
  shouldRetryXMatrixQuery,
  unexpectedResponse,
} = require("./query/api-client.ts");
const { MessageSendDeadlineError, isMessageSendDeadlineError } = require("./relay-v2/message-send-deadline.ts");
const { webErrorReporting } = require("./server-error-reporting.ts");
const {
  FIRST_ASK_AFTER_ANSWERS,
  QUIET_AFTER_PUT_OFF_MS,
  afterAgentAnswer,
  afterOpeningRepository,
  afterPutOff,
  readStarPromptRecord,
  writeStarPromptRecord,
} = require("./star-prompt.ts");
const { markStartup, reportStartupTiming } = require("./startup-timing.ts");
const {
  emptySupportHandoffDraft,
  isSupportableFailureNotice,
  readCountLabel,
  readSupportHandoffPart,
  refreshSupportHandoffReads,
  supportAccessNoteOf,
  supportHandoffCardOf,
  supportHandoffQueryKey,
  supportHandoffRequestOf,
  supportLogMachines,
} = require("./support-handoff.ts");
const {
  UserFacingProblem,
  describeError,
  isAbort,
  isSessionEndedMessage,
  userErrorMessage,
} = require("./user-facing-error.ts");

const flush = () => new Promise((resolve) => setImmediate(resolve));

function createFakeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn, capture = false) {
      const key = `${type}:${Boolean(capture)}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(fn);
    },
    removeEventListener(type, fn, capture = false) {
      listeners.get(`${type}:${Boolean(capture)}`)?.delete(fn);
    },
    emit(type, event, capture = false) {
      for (const fn of Array.from(listeners.get(`${type}:${Boolean(capture)}`) ?? [])) fn(event);
    },
  };
}

function createFakeSentry(eventId = "abcdef0123456789abcdef0123456789") {
  const state = { initOptions: null, captured: [] };
  return {
    state,
    module: {
      init: (options) => { state.initOptions = options; },
      captureException: (error, hint) => {
        state.captured.push({ error, hint });
        return eventId;
      },
    },
  };
}

test("browser-error-reporting scrubs crashes, buffers boot, bypasses boundary Dedupe, and probes assets", async () => {
  assert.equal(isSignedInAppRoute("/app/s/channels/c"), true);
  assert.equal(isSignedInAppRoute("/apple"), false);

  const sentry = createFakeSentry("11112222333344445555666677778888");
  const sentinel = "SENTINEL private channel text";
  let allowed = false;
  const reporting = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    release: () => "xmatrix-v5.0.0",
    isSignedInRoute: () => true,
    maySendNow: async () => allowed,
    target: createFakeTarget(),
    loadSentry: async () => sentry.module,
    reportFallbackDefect: async () => "fallback-ref",
  });
  assert.equal(await reporting.reportScreenRenderError(Object.assign(new Error("chunk"), { name: "ChunkLoadError" })), null);
  const err = Object.assign(new TypeError(sentinel), { digest: "DIGEST_42" });
  err.stack = `TypeError: ${sentinel}\n    at render (https://xmatrix.sh/assets/chunks/app/page.js:12:34)`;
  assert.equal(await reporting.reportScreenRenderError(err), null);
  allowed = true;
  const [r1, r2] = await Promise.all([
    reporting.reportScreenRenderError(err, {
      boundary: "route",
      componentStack: "\n    at LiveBlockEditor (https://xmatrix.sh/assets/chunk.js:1:2)\n    at WorkspaceMessageRow",
    }),
    reporting.reportScreenRenderError(err, { boundary: "route" }),
  ]);
  assert.equal(r1, r2);
  assert.equal(sentry.state.captured.length, 1);

  const processed = await sentry.state.initOptions.beforeSend(
    {
      event_id: r1,
      platform: "javascript",
      level: "error",
      tags: { component: "web", ...sentry.state.captured[0].hint.captureContext.tags },
      extra: { ...sentry.state.captured[0].hint.captureContext.extra },
      exception: { values: [{ type: "TypeError", value: sentinel, mechanism: sentry.state.captured[0].hint.mechanism }] },
    },
    { originalException: err },
  );
  assert.equal(JSON.stringify(processed).includes("SENTINEL"), false);
  assert.equal(processed.tags.operation, "screen.route_error");
  assert.equal(processed.extra.componentTrail, "LiveBlockEditor/WorkspaceMessageRow");

  // Boot buffering + Dedupe integration bypass for react.error_boundary
  const bootTarget = createFakeTarget();
  const bootSentry = createFakeSentry();
  const subs = new Set();
  let bootEnabled = false;
  let idleCb = null;
  const boot = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => true,
    isEnabled: () => bootEnabled,
    maySendNow: async () => bootEnabled,
    subscribePreference: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    target: bootTarget,
    scheduleIdle: (cb) => { idleCb = cb; },
    loadSentry: async () => bootSentry.module,
  });
  boot.init();
  bootTarget.emit("error", { error: new TypeError("boot"), filename: "https://xmatrix.sh/app.js", lineno: 1, colno: 1 });
  bootEnabled = true;
  for (const fn of subs) fn();
  idleCb();
  await flush();
  assert.equal(bootSentry.state.captured.length, 1);

  const wrapped = bootSentry.state.initOptions.integrations([{ name: "Breadcrumbs" }, dedupeIntegration(), { name: "GlobalHandlers" }]);
  const dedupe = wrapped.find((i) => i.name === "Dedupe");
  const mkEv = (id, type) => ({
    event_id: id,
    exception: { values: [{ type: "ReferenceError", value: "v", mechanism: { type, handled: type === "react.error_boundary" } }] },
  });
  assert.equal(dedupe.processEvent(mkEv("e1", "react.error_boundary"), {}, {})?.event_id, "e1");
  assert.equal(dedupe.processEvent(mkEv("e2", "react.error_boundary"), {}, {})?.event_id, "e2");
  assert.equal(dedupe.processEvent(mkEv("g1", "onerror"), {}, {})?.event_id, "g1");
  assert.equal(dedupe.processEvent(mkEv("g2", "onerror"), {}, {}), null);

  // Verified delivery & fallback on blocked/429/silent drops
  let mode = "ok";
  let seq = 0;
  let fbDelivery = 0;
  const hooks = new Map();
  let initOpts;
  let inFlight = Promise.resolve();
  const deliverySdk = {
    init: (o) => { initOpts = o; },
    getClient: () => ({
      on: (n, fn) => {
        if (!hooks.has(n)) hooks.set(n, new Set());
        hooks.get(n).add(fn);
        return () => hooks.get(n)?.delete(fn);
      },
    }),
    captureException(error, hint) {
      const eventId = `evt0000000000000000000000000000${++seq}`.slice(0, 32);
      if (mode === "silent") return eventId;
      const ev = {
        event_id: eventId,
        platform: "javascript",
        level: "error",
        exception: { values: [{ type: error.name, value: error.message }] },
        tags: hint?.captureContext?.tags,
      };
      inFlight = Promise.resolve(initOpts.beforeSend(ev, { originalException: error })).then((p) => {
        if (!p) return;
        const resp = mode === "ok" ? { statusCode: 200 } : mode === "429" ? { statusCode: 429 } : {};
        for (const fn of hooks.get("afterSendEvent") ?? []) fn(p, resp);
      });
      return eventId;
    },
    flush: async () => {
      await inFlight;
      return true;
    },
  };
  const delRep = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => true,
    maySendNow: async () => true,
    deliveryTimeoutMs: 200,
    target: createFakeTarget(),
    loadSentry: async () => deliverySdk,
    reportFallbackDefect: async () => `fb-${++fbDelivery}`,
  });
  assert.match(await delRep.reportScreenRenderError(new ReferenceError("ok")), /^evt/u);
  for (const m of ["blocked", "429", "silent"]) {
    mode = m;
    assert.match(await delRep.reportScreenRenderError(new ReferenceError(m)), /^fb-/u);
  }
  assert.equal(fbDelivery, 3);

  // ResourceLoadError & SW_ERROR relay + probeVersionedResourceAsset
  const resTarget = createFakeTarget();
  const swTarget = createFakeTarget();
  const resSentry = createFakeSentry();
  let assetProbe = { status: "ok" };
  const resRep = createBrowserErrorReporting({
    dsn: "https://key@o1.ingest.us.sentry.io/2",
    isSignedInRoute: () => true,
    isEnabled: () => true,
    maySendNow: async () => true,
    origin: () => "https://beta.xmatrix.page",
    buildId: () => "b-21",
    isOnline: () => true,
    target: resTarget,
    serviceWorkerTarget: swTarget,
    scheduleIdle: () => {},
    checkLiveBuild: async () => ({ status: "current" }),
    probeResourceAsset: async () => assetProbe,
    loadSentry: async () => resSentry.module,
  });
  resRep.init();
  await resRep.ensureBrowserSentry();
  resTarget.emit("error", { target: { tagName: "LINK", href: "https://beta.xmatrix.page/assets/a-1234.js" } }, true);
  const mkResEv = (cap) => ({
    event_id: "11223344556677889900aabbccddeeff",
    platform: "javascript",
    level: "error",
    tags: { component: "web", ...cap.hint.captureContext.tags },
    extra: { ...cap.hint.captureContext.extra },
    exception: { values: [{ type: cap.error.name, value: "x" }] },
  });
  const cap0 = resSentry.state.captured[0];
  assert.equal(await resSentry.state.initOptions.beforeSend(mkResEv(cap0), { originalException: cap0.error }), null);
  assetProbe = { status: "bad_mime", httpStatus: 200 };
  resTarget.emit("error", { target: { tagName: "LINK", href: "https://beta.xmatrix.page/assets/b-1234.js" } }, true);
  const cap1 = resSentry.state.captured[1];
  const kept = await resSentry.state.initOptions.beforeSend(mkResEv(cap1), { originalException: cap1.error });
  assert.equal(kept.extra.assetCheck, "bad_mime");
  swTarget.emit("message", { data: { type: "SW_ERROR", kind: "shell_navigation_failed", path: "/app" } }, false);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(resSentry.state.captured.at(-1).error.code, "shell_navigation_failed");

  for (const [url, resp, expected] of [
    [
      "https://beta.xmatrix.page/assets/a.js",
      () => new Response(null, { status: 200, headers: { "content-type": "text/javascript" } }),
      { status: "ok" },
    ],
    [
      "https://beta.xmatrix.page/assets/a.js",
      () => new Response(null, { status: 200, headers: { "content-type": "text/html" } }),
      { status: "bad_mime", httpStatus: 200 },
    ],
    [
      "https://beta.xmatrix.page/assets/a.js",
      () => new Response(null, { status: 404, headers: { "x-xmatrix-build-id": "b-22" } }),
      { status: "stale" },
    ],
    [
      "https://beta.xmatrix.page/assets/a.js",
      () => new Response(null, { status: 404, headers: { "x-xmatrix-build-id": "b-21" } }),
      { status: "http_error", httpStatus: 404 },
    ],
    [
      "https://beta.xmatrix.page/assets/a.js",
      () => { throw new TypeError("Load failed"); },
      { status: "network_error" },
    ],
  ]) {
    assert.deepEqual(await probeVersionedResourceAsset(url, "b-21", async () => resp()), expected);
  }
});

test("diagnostics-preference, diagnostic-send-points, and send-paths enforce consent and privacy", async (t) => {
  t.after(() => configureDiagnosticsConsent(null, { environment: null }));
  const setupHub = ({
    accountRegime = "default-ok",
    requestRegime = "default-ok",
    choice = null,
    build = "beta",
    doNotTrack = null,
    globalPrivacyControl = false,
    storage = createMemoryStorage(),
  } = {}) => {
    const state = { accountRegime, requestRegime, choice, writes: [], now: 1_000_000 };
    configureDiagnosticsConsent(
      {
        read: async () => ({
          accountRegime: state.accountRegime,
          requestRegime: state.requestRegime,
          choice: state.choice,
        }),
        write: async (next) => {
          state.writes.push(next);
          state.choice = next;
        },
      },
      { build, environment: { now: () => state.now, storage, doNotTrack, globalPrivacyControl } },
    );
    return state;
  };

  const st = setupHub();
  assert.equal(await diagnosticsMaySendNow(), true);
  assert.deepEqual(currentDiagnosticsDecision(), { send: true, prompt: "notice" });
  st.requestRegime = "consent-required";
  st.now += 11 * 60_000;
  assert.equal(await diagnosticsMaySendNow(), false);
  dismissDiagnosticsPrompt("opt-in");
  assert.equal(diagnosticsPromptDismissed("opt-in"), true);
  await chooseDiagnostics("opted-in");
  assert.equal(await diagnosticsMaySendNow(), true);
  await chooseDiagnostics("opted-out");
  assert.equal(await diagnosticsMaySendNow(), false);

  setupHub({ build: "stable" });
  assert.equal(await diagnosticsMaySendNow(), false);
  setupHub({ doNotTrack: "1" });
  assert.equal(await diagnosticsMaySendNow(), false);
  setupHub({ globalPrivacyControl: true, choice: "opted-in" });
  assert.equal(await diagnosticsMaySendNow(), true);

  const legacy = createMemoryStorage({ [LEGACY_DIAGNOSTICS_STORAGE_KEY]: "true" });
  const mig = setupHub({ requestRegime: "consent-required", storage: legacy });
  assert.equal(await diagnosticsMaySendNow(), true);
  assert.deepEqual(mig.writes, ["opted-in"]);
  assert.equal(legacy.getItem(LEGACY_DIAGNOSTICS_STORAGE_KEY), null);

  const sent = capturedDiagnosticPosts(t);
  const sentinel = "SENTINEL /Users/ada/notes";
  recordOnboardingStep("tok", { step: "command_copied", surface: sentinel });
  recordOnboardingStep("tok", { step: "command_copied", surface: "welcome" });
  markStartup("shell");
  reportStartupTiming("tok", sentinel);
  reportStartupTiming("tok", "warm");
  await flush();
  assert.equal(sent.length, 2);
  assert.equal(JSON.stringify(sent).includes("SENTINEL"), false);

  const paths = [];
  const restore = patchGlobals({
    window: globalThis.window ?? globalThis,
    fetch: async (input) => {
      paths.push(new URL(String(input), "https://app.example").pathname);
      return Response.json({ reference: "feedface0123456789abcdef01234567" }, { status: 202 });
    },
  });
  try {
    setupHub({ requestRegime: "consent-required" });
    assert.equal(await reportClientDefectWithReference("Couldn't show", new TypeError("x")), null);
    reportDesktopDaemonFailure("tok", { stage: "spawn", exitCode: 1, detail: "exp" }, { platform: "darwin", version: "1.0.0" }, { explicit: true });
    await new Promise((r) => setTimeout(r, 15));
    assert.deepEqual(paths, ["/api/xmatrix/observable/desktop-daemon-failure"]);
    setupHub({ requestRegime: "default-ok" });
    assert.equal(
      await reportClientDefectWithReference("Couldn't show", new TypeError("x")),
      "feedface0123456789abcdef01234567",
    );
  } finally {
    restore();
  }
});

test("error-noise, server-error-reporting, error-sign-in, user-facing-error, norn-trace, support-handoff, star-prompt", async (t) => {
  const wpErr = new TypeError("Cannot read properties of undefined (reading 'call')");
  wpErr.stack = `${wpErr.message}\n    at r (https://xmatrix.sh/_next/static/chunks/webpack-3f1c.js:1:123)`;
  assert.equal(isStaleBuild(wpErr), true);
  assert.equal(isBrowserNotice(new Error("ResizeObserver loop limit exceeded")), true);
  assert.equal(
    isBrowserNoticeReport(null, { exception: { values: [{ type: "Error", value: "ResizeObserver loop limit exceeded" }] } }),
    true,
  );
  assert.deepEqual(earlyScriptLocation({ filename: "https://xmatrix.page/a.js?tok=1#h", lineno: 2, colno: 3 }), {
    script: "https://xmatrix.page/a.js",
    line: 2,
    column: 3,
  });
  assert.equal(redactAppShellLocation("https://xmatrix.sh/app/s-1/channels/c-2"), "https://xmatrix.sh/app/*/channels/*");
  assert.equal(isAppShellRouteLocation("/app/*/channels/*"), true);
  assert.equal(onErrorEventFacts({ filename: "/app/s/channels/c", lineno: 1, colno: 2, error: new Error("") }).routeFrame, true);
  const to = new DOMException("timed out", "TimeoutError");
  to.stack = "TimeoutError: timed out";
  assert.equal(rejectionEventFacts(to).domException, true);
  const sfErr = Object.assign(new TypeError("SENTINEL"), {
    digest: "d1",
    stack: "TypeError: SENTINEL\n    at P (https://xmatrix.sh/app/s1/channels/c1:1:2)",
  });
  const sf = screenFailureEventFacts(
    sfErr,
    "global",
    "\n    at div\n    at LiveBlockEditor (https://beta.xmatrix.page/assets/chunk.js:1:2)\n    at WorkspaceMessageRow\n    at span\n    at WorkspaceMessageTimeline (https://beta.xmatrix.page/app/secret-space/channels/secret-ch:1:1)",
  );
  assert.equal(sf.digest, "d1");
  assert.equal(sf.componentTrail, "LiveBlockEditor/WorkspaceMessageRow/WorkspaceMessageTimeline");
  assert.equal(JSON.stringify(sf).includes("SENTINEL"), false);
  assert.equal(JSON.stringify(sf).includes("secret-space"), false);
  assert.equal(isClientDisconnect(new Error("failed to pipe response", { cause: new Error("Network connection lost.") })), true);

  // server-error-reporting
  const sentServer = [];
  const prevDsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  process.env.NEXT_PUBLIC_SENTRY_DSN = "https://key@o1.ingest.us.sentry.io/2";
  const restoreServer = patchGlobals({
    fetch: async (_u, init) => {
      sentServer.push(String(init.body));
      return new Response("{}", { status: 200 });
    },
  });
  try {
    const rep = await webErrorReporting();
    console.error(new Error("failed to pipe response", { cause: new Error("Network connection lost.") }));
    await rep.sendErrorReports();
    assert.equal(sentServer.length, 0);
    console.error(new Error("failed to pipe response", { cause: new Error("render failed") }));
    await rep.sendErrorReports();
    assert.equal(sentServer.length, 1);
  } finally {
    restoreServer();
    if (prevDsn === undefined) delete process.env.NEXT_PUBLIC_SENTRY_DSN;
    else process.env.NEXT_PUBLIC_SENTRY_DSN = prevDsn;
  }

  // error-sign-in
  const popup = { opener: "parent" };
  const assigned = [];
  const win = {
    location: { pathname: "/app/channels/ch-1", search: "?tab=flow", hash: "#draft", assign: (u) => assigned.push(u) },
    open: () => popup,
  };
  triggerErrorSignIn({ preserveDraft: true }, { win, requestEmbed: () => false });
  assert.equal(popup.opener, null);
  assert.equal(buildErrorSignInHref({ location: { pathname: "/login", search: "?next=%2Fapp", hash: "" } }), "/login");

  // user-facing-error + Query CancelledError + MessageSendDeadlineError + cross-browser stacks
  const action = "Couldn't load transfer proposals";
  const api = (x) => new XMatrixApiError({ message: "Request failed (500)", status: 500, ...x });
  assert.equal(describeError(new DOMException("aborted", "AbortError"), action), null);
  assert.equal(userErrorMessage(undefined, action), null);
  assert.equal(describeError(api({ status: 401, message: "Invalid" }), action).requiresSignIn, true);
  assert.equal(isSessionEndedMessage(describeError(api({ status: 401, message: "Invalid" }), action).message), true);
  assert.equal(describeError(unexpectedResponse("The Automation"), "Couldn't update").reference, "unexpected_response");
  const outage = api({ status: 503, code: "postgres_unavailable", message: "x", retryable: true });
  shouldRetryXMatrixQuery(2, outage);
  assert.match(describeError(outage, action).message, /still unavailable after several tries/u);
  const refErr = await errorFromResponse(
    Response.json({ error: "Internal", code: "internal_error", reference: "0123456789abcdef0123456789abcdef" }, { status: 500 }),
  );
  assert.equal(describeError(refErr, action).report, "0123456789abcdef0123456789abcdef");
  assert.equal(isMessageSendDeadlineError(Object.assign(new Error("x"), { name: "MessageSendDeadlineError" })), true);
  assert.equal(describeError(new MessageSendDeadlineError(), "Couldn't send").retryable, true);
  assert.equal(describeError(new UserFacingProblem("Couldn't send. Retry.", true), "Couldn't send").message, "Couldn't send. Retry.");

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const pendingQ = qc.fetchQuery({ queryKey: ["c"], queryFn: () => new Promise(() => {}) });
  qc.removeQueries({ queryKey: ["c"] });
  assert.equal(isAbort(await pendingQ.catch((e) => e)), true);
  qc.clear();

  const sentDefects = capturedDiagnosticPosts(t);
  for (const [engine, stack] of [
    ["Safari", "load@https://xmatrix.sh/app.js:10:20"],
    ["Firefox", "load@https://xmatrix.sh/app.js:10:20\n@https://xmatrix.sh/i.js:1:2"],
    ["Chrome", "Error: SENTINEL\n    at load (https://xmatrix.sh/app.js:10:20)"],
  ]) {
    const e = new Error("SENTINEL");
    e.stack = stack;
    reportClientDefect(`Couldn't load ${engine}`, e);
  }
  await flush();
  const repReq = createRequire(require.resolve("@xmatrix/protocol/error-reporting"));
  const parseWorkerStack = repReq("@sentry/core").createStackParser(repReq("@sentry/core/server").nodeStackLineParser());
  assert.equal(sentDefects.length, 3);
  for (const body of sentDefects) {
    assert.equal(JSON.stringify(body).includes("SENTINEL"), false);
    assert.ok(parseClientDefectReport({ ...body, action: "That didn't work" }));
    assert.equal(parseWorkerStack(`${body.name}: \n${body.stack}`).at(-1).lineno, 10);
  }

  // norn-trace-lines
  assert.equal(splitHighlightedHtmlLines('<span class="s">"a\nb"</span>').length, 2);
  const rows = buildTracedLineRows("let a = 1\nlet b = 2", null, [
    { startLine: 1, endLine: 2, anchorLine: 1, kind: "binding", status: "waiting" },
  ]);
  assert.equal(rows[1].spanStatus, "waiting");
  assert.deepEqual(lineRangeOffsets("let x = 1\nlet y = 2", 2, 2), { from: 10, to: 19, anchorEnd: 19 });
  const req = {
    holder: "@GSC",
    text: "api_read",
    askedAt: "2026-12-10T08:00:00Z",
    by: null,
    outcome: "answered",
    reply: null,
    settledAt: "2026-12-10T08:00:01Z",
    durationMs: 1000,
    effect: { appId: "gsc", appName: "GSC", action: "api_read", verb: "read", binding: "r", method: "GET", target: "/sites", shape: "list<20>", private: true },
  };
  assert.equal(
    formatInlineTraceSummary({ startLine: 1, endLine: 1, anchorLine: 1, kind: "binding", status: "done", requestIndex: 0 }, [req])?.primary,
    "GET /sites",
  );
  assert.deepEqual(
    summarizeTraceHeader({
      name: "d",
      state: "completed",
      durationMs: 1200,
      requests: [],
      next: [],
      trace: [{ startLine: 1, endLine: 1, anchorLine: 1, kind: "return", status: "done" }],
    }),
    { tone: "done", label: "1 step · 1.2s" },
  );
  const cands = extractOwnedCardCandidates([
    { id: "m1", metadata: { nornRequest: { ref: "r1", verb: "confirm", holder: "@Daniel", holderUserId: "u1", text: "Approve?", options: ["Yes"] } } },
  ]);
  const openReq = {
    holder: "@Daniel",
    text: "Approve?",
    askedAt: "2026-12-10T10:00:00Z",
    by: null,
    outcome: null,
    reply: null,
    settledAt: null,
  };
  assert.equal(matchOwnedCardForRequest(openReq, "waiting", cands)?.item.id, "m1");

  // support-handoff & star-prompt
  const draft = emptySupportHandoffDraft();
  assert.equal(supportHandoffRequestOf({ ...draft, line: "broken" }), undefined);
  assert.deepEqual(
    supportHandoffRequestOf({
      ...draft,
      line: "broken",
      consent: true,
      parts: { ...draft.parts, logs: true },
      logExcerpt: "err",
    }),
    { line: "broken", parts: ["logs"], consent: true, logExcerpt: "err" },
  );
  assert.deepEqual(
    supportLogMachines([{ status: "online", name: "d", machineId: "m1", machineName: "Mac", hostname: "a" }]),
    [{ machineId: "m1", label: "Mac" }],
  );
  assert.equal(isSupportableFailureNotice({ source: "turn_stalled" }), true);
  assert.deepEqual(supportHandoffCardOf({ supportHandoff: { grantId: "g1", spaceId: "s1", parts: ["messages", "bad"] } }).parts, ["messages"]);
  const handoffQc = new QueryClient();
  const hKey = supportHandoffQueryKey("u1", "s1", "g1");
  handoffQc.setQueryData(hKey, { readCount: 0 });
  await refreshSupportHandoffReads(handoffQc, supportAccessNoteOf({ supportAccess: { grantId: "g1", spaceId: "s1", readAt: "2026-11-24T14:00:00Z" } }));
  assert.equal(handoffQc.getQueryState(hKey).isInvalidated, true);
  handoffQc.clear();
  assert.deepEqual([0, 1, 3].map(readCountLabel), ["0 reads", "1 read", "3 reads"]);

  const store = createMemoryStorage();
  let rec = readStarPromptRecord(store);
  let ask = false;
  for (let i = 0; i < FIRST_ASK_AFTER_ANSWERS; i += 1) ({ record: rec, ask } = afterAgentAnswer(rec, 1_000_000));
  assert.equal(ask, true);
  const putOff = afterPutOff(rec, 1_000_000);
  assert.equal(putOff.askAfter, FIRST_ASK_AFTER_ANSWERS * 2);
  let earlyRec = putOff;
  for (let i = 0; i < FIRST_ASK_AFTER_ANSWERS * 2; i += 1) ({ record: earlyRec, ask } = afterAgentAnswer(earlyRec, 1_000_000 + QUIET_AFTER_PUT_OFF_MS - 1));
  assert.equal(ask, false);
  writeStarPromptRecord(store, afterOpeningRepository(rec));
  assert.equal(afterAgentAnswer(readStarPromptRecord(store), Number.MAX_SAFE_INTEGER).ask, false);
});

test("startup-timing drops reports when the page starts hidden, backgrounds mid-startup, or fires pagehide", async (t) => {
  const modPath = require.resolve("./startup-timing.ts");
  const sent = capturedDiagnosticPosts(t);
  async function runScenario({ initialHidden = false, visibilityEntries = [], action }) {
    const startIdx = sent.length;
    const doc = Object.assign(createFakeTarget(), { hidden: initialHidden });
    const win = createFakeTarget();
    const prevPerf = globalThis.performance;
    const restore = patchGlobals({
      document: doc,
      window: win,
      performance: {
        now: () => prevPerf.now(),
        mark: () => undefined,
        getEntriesByType: (type) => (type === "visibility-state" ? visibilityEntries : []),
      },
    });
    delete require.cache[modPath];
    try {
      const fresh = require(modPath);
      action(fresh, { doc, win });
      await flush();
      return sent.slice(startIdx);
    } finally {
      delete require.cache[modPath];
      restore();
    }
  }

  const markAndReport = (mod) => {
    mod.markStartup("entry");
    mod.markStartup("list");
    mod.markStartup("visible");
    mod.reportStartupTiming("tok", "warm");
  };

  const hiddenMidStart = await runScenario({
    action: (mod, { doc }) => {
      mod.markStartup("entry");
      mod.markStartup("list");
      doc.hidden = true;
      doc.emit("visibilitychange", {});
      doc.hidden = false;
      doc.emit("visibilitychange", {});
      mod.markStartup("visible");
      mod.reportStartupTiming("tok", "warm");
    },
  });
  assert.equal(hiddenMidStart.length, 0);

  const startedHidden = await runScenario({
    initialHidden: true,
    action: (mod, { doc }) => {
      doc.hidden = false;
      doc.emit("visibilitychange", {});
      markAndReport(mod);
    },
  });
  assert.equal(startedHidden.length, 0);

  const priorHiddenEntry = await runScenario({
    visibilityEntries: [{ name: "hidden", startTime: 0 }, { name: "visible", startTime: 9_000 }],
    action: markAndReport,
  });
  assert.equal(priorHiddenEntry.length, 0);

  const onPageHide = await runScenario({
    action: (mod, { win }) => {
      mod.markStartup("list");
      win.emit("pagehide", {});
      mod.reportStartupTiming("tok", "warm");
    },
  });
  assert.equal(onPageHide.length, 0);

  const visibleForeground = await runScenario({
    visibilityEntries: [{ name: "visible", startTime: 0 }],
    action: markAndReport,
  });
  assert.equal(visibleForeground.length, 1);
});

test("support reads document order and can page past a window of hidden blocks", async () => {
  const before = { beforePosition: "a+/=&", beforeBlockId: "app:github:pr:owner/repo#45" };
  const blocks = [
    { blockId: "moved", author: "Cam", body: "Intro", sequence: 9 },
    { blockId: "older", author: "Sam", body: "Detail", sequence: 2 },
  ];
  const urls = [];
  const restore = patchGlobals({
    fetch: async (url) => {
      urls.push(new URL(url, "https://example.org"));
      return Response.json({ document: urls.length === 1 ? { blocks: [], ...before } : { blocks } });
    },
  });
  try {
    const read = (part, cursor) => readSupportHandoffPart("token", "space", "grant", part, cursor);
    const tail = await read("messages");
    assert.deepEqual(tail.document, { blocks: [], ...before });
    const earlier = await read("messages", tail.document);
    assert.deepEqual(earlier.document.blocks, blocks);
    await read("diagnostics");
    await read("logs");
    assert.match(urls[0].pathname, /support-handoffs\/grant\/messages$/);
    assert.equal(urls[0].search, "?view=document");
    assert.deepEqual(Object.fromEntries(urls[1].searchParams), { view: "document", ...before });
    assert.deepEqual(urls.slice(2).map(url => url.search), ["", ""]);
  } finally {
    restore();
  }
});
