const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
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
const { webErrorReporting } = require("./server-error-reporting.ts");

test("a stale build is recognised from a failed chunk fetch or a module webpack no longer has", () => {
  const chunk = Object.assign(new Error("Loading chunk 925 failed."), { name: "ChunkLoadError" });
  assert.equal(isStaleBuild(chunk), true);
  assert.equal(isStaleBuild(new TypeError("Importing a module script failed.")), true);
  assert.equal(isStaleBuild(new TypeError("error loading dynamically imported module: https://xmatrix.sh/_next/static/chunks/1.js")), true);
  const missing = new TypeError("Cannot read properties of undefined (reading 'call')");
  missing.stack = `${missing.message}\n    at r (https://xmatrix.sh/_next/static/chunks/webpack-3f1c.js:1:123)`;
  assert.equal(isStaleBuild(missing), true);
  const ours = new TypeError("Cannot read properties of undefined (reading 'call')");
  ours.stack = `${ours.message}\n    at send (https://xmatrix.sh/_next/static/chunks/app/page-1.js:3:9)`;
  assert.equal(isStaleBuild(ours), false, "the same TypeError in our own code is a real failure");
  assert.equal(isStaleBuild("Loading chunk 1 failed"), false);
});

test("ResizeObserver's dropped layout pass is a browser notice, not a page failure", () => {
  assert.equal(isBrowserNotice(new Error("ResizeObserver loop limit exceeded")), true);
  assert.equal(isBrowserNotice("ResizeObserver loop completed with undelivered notifications."), true);
  assert.equal(isBrowserNotice(new Error("Cannot render ResizeObserver panel")), false);
});

test("XMATRIX-WEB-7: the notice is recognised when the browser's error event carries no Error", () => {
  const report = message => ({ exception: { values: [{ type: "Error", value: message }] } });
  assert.equal(isBrowserNoticeReport(null, report("ResizeObserver loop limit exceeded")), true);
  assert.equal(isBrowserNoticeReport(undefined, report("ResizeObserver loop completed with undelivered notifications.")), true);
  assert.equal(isBrowserNoticeReport(null, report("Cannot read properties of null (reading 'dataset')")), false);
  assert.equal(isBrowserNoticeReport(new Error("render failed"), {}), false);
});

test("XMATRIX-WEB-10/11: an early script error keeps its path, line and column, and drops the query", () => {
  assert.deepEqual(earlyScriptLocation({
    filename: "https://xmatrix.page/_next/static/chunks/app/page.js?token=secret#part",
    lineno: 12,
    colno: 4,
  }), { script: "https://xmatrix.page/_next/static/chunks/app/page.js", line: 12, column: 4 });
  assert.deepEqual(earlyScriptLocation({ filename: "", lineno: 0, colno: 0 }), {});
  assert.deepEqual(earlyScriptLocation({}), {});
});

test("XMATRIX-WEB-17: app-shell locations drop Space and Channel ids; chunk URLs stay", () => {
  assert.equal(
    redactAppShellLocation("/app/example-space/channels/example-channel-7cf7b84cf8e0"),
    "/app/*/channels/*",
  );
  assert.equal(
    redactAppShellLocation("https://xmatrix.sh/app/space-1/channels/chan-2"),
    "https://xmatrix.sh/app/*/channels/*",
  );
  assert.equal(
    redactAppShellLocation("https://xmatrix.sh/_next/static/chunks/app/page.js"),
    "https://xmatrix.sh/_next/static/chunks/app/page.js",
  );
  assert.equal(isAppShellRouteLocation("/app/*/channels/*"), true);
  assert.equal(isAppShellRouteLocation("https://xmatrix.sh/_next/static/chunks/app/page.js"), false);
});

test("XMATRIX-WEB-17: onerror facts keep location flags without the error text", () => {
  const empty = onErrorEventFacts({
    filename: "/app/example-space/channels/example-channel",
    lineno: 1777,
    colno: 34,
    error: new Error(""),
  });
  assert.equal(empty.script, "/app/*/channels/*");
  assert.equal(empty.line, 1777);
  assert.equal(empty.column, 34);
  assert.equal(empty.hasError, true);
  assert.equal(empty.emptyMessage, true);
  assert.equal(empty.messageLen, 0);
  assert.equal(empty.errorName, "Error");
  assert.equal(empty.routeFrame, true);
  assert.ok(!JSON.stringify(empty).includes("example-channel"));

  const resource = onErrorEventFacts({
    filename: "https://xmatrix.sh/_next/static/chunks/x.js",
    lineno: 1,
    colno: 1,
    error: null,
    message: "",
    target: { tagName: "img" },
  });
  assert.equal(resource.hasError, false);
  assert.equal(resource.errorName, "null");
  assert.equal(resource.resourceTag, "IMG");
  assert.equal(resource.routeFrame, undefined);
});

test("XMATRIX-WEB-19: rejection facts keep TimeoutError shape without the message text", () => {
  // Production WEB-19 had zero frames; clear the Node-filled stack to match.
  const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
  timeout.stack = "TimeoutError: The operation was aborted due to timeout";
  const bare = rejectionEventFacts(timeout);
  assert.equal(bare.rejection, true);
  assert.equal(bare.domException, true);
  assert.equal(bare.errorName, "TimeoutError");
  assert.equal(bare.hasError, true);
  assert.equal(bare.emptyMessage, false);
  assert.equal(bare.messageLen, "The operation was aborted due to timeout".length);
  assert.equal(bare.emptyStack, true);
  assert.equal(bare.stackFrames, 0);
  assert.equal(bare.hasCause, false);
  assert.ok(!JSON.stringify(bare).includes("aborted due to timeout"));

  const withStack = new DOMException("Request exceeded its deadline", "TimeoutError");
  withStack.stack = "TimeoutError: Request exceeded its deadline\n    at fetchTicket (https://xmatrix.sh/_next/static/chunks/app/page.js:10:20)";
  const located = rejectionEventFacts(withStack);
  assert.equal(located.emptyStack, false);
  assert.equal(located.stackFrames, 1);
  assert.equal(located.script, "https://xmatrix.sh/_next/static/chunks/app/page.js");
  assert.ok(!JSON.stringify(located).includes("exceeded its deadline"));

  const caused = new DOMException("outer", "TimeoutError");
  Object.defineProperty(caused, "cause", { value: new TypeError("inner") });
  assert.equal(rejectionEventFacts(caused).causeName, "TypeError");
});

test("screenFailureEventFacts keeps boundary, digest, and stack shape without message text", () => {
  const error = Object.assign(
    new TypeError("SENTINEL private conversation message"),
    { digest: "1234567890" },
  );
  error.stack = "TypeError: SENTINEL private conversation message\n    at Panel (https://xmatrix.sh/app/space-secret/channels/chan-secret:10:20)";
  const facts = screenFailureEventFacts(error, "global");
  assert.equal(facts.boundary, "global");
  assert.equal(facts.hasDigest, true);
  assert.equal(facts.digest, "1234567890");
  assert.equal(facts.errorName, "TypeError");
  assert.equal(facts.stackFrames, 1);
  assert.equal(facts.emptyStack, false);
  assert.equal(facts.script, "https://xmatrix.sh/app/*/channels/*");
  assert.equal(facts.routeFrame, true);
  assert.ok(!JSON.stringify(facts).includes("SENTINEL"));
  assert.ok(!JSON.stringify(facts).includes("space-secret"));
  assert.ok(!JSON.stringify(facts).includes("chan-secret"));
});

test("only a response the visitor stopped reading counts as a disconnect", () => {
  assert.equal(isClientDisconnect(new Error("failed to pipe response", { cause: new Error("Network connection lost.") })), true);
  assert.equal(isClientDisconnect(new Error("failed to pipe response", { cause: new Error("render failed") })), false);
  assert.equal(isClientDisconnect(new Error("failed to pipe response")), false);
});

// XMATRIX-WEB-4: Next.js logs pipe failures through console.error in addition
// to onRequestError; the Web Worker reporter must drop client disconnects on
// both paths while still reporting real server pipe failures.
test("XMATRIX-WEB-4: Web server console reporting drops client disconnects and keeps real pipe errors", async (t) => {
  const sent = [];
  const previousDsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const previousRelease = process.env.NEXT_PUBLIC_SENTRY_RELEASE;
  const previousFetch = globalThis.fetch;
  process.env.NEXT_PUBLIC_SENTRY_DSN = "https://key@o1.ingest.us.sentry.io/2";
  process.env.NEXT_PUBLIC_SENTRY_RELEASE = "xmatrix-web-test";
  globalThis.fetch = async (_url, init) => {
    sent.push(String(init.body));
    return new Response("{}", { status: 200 });
  };
  t.after(() => {
    globalThis.fetch = previousFetch;
    if (previousDsn === undefined) delete process.env.NEXT_PUBLIC_SENTRY_DSN;
    else process.env.NEXT_PUBLIC_SENTRY_DSN = previousDsn;
    if (previousRelease === undefined) delete process.env.NEXT_PUBLIC_SENTRY_RELEASE;
    else process.env.NEXT_PUBLIC_SENTRY_RELEASE = previousRelease;
  });

  const reporting = await webErrorReporting();
  assert.ok(reporting);
  console.error(new Error("failed to pipe response", { cause: new Error("Network connection lost.") }));
  await reporting.sendErrorReports();
  assert.equal(sent.length, 0);

  console.error(new Error("failed to pipe response", { cause: new Error("render failed") }));
  await reporting.sendErrorReports();
  assert.equal(sent.length, 1);
  assert.match(sent[0], /render failed/u);
});
