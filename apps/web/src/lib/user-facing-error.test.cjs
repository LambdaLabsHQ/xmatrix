const assert = require("node:assert/strict");
const test = require("node:test");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { XMatrixApiError, unexpectedResponse } = require("./query/api-client.ts");
const { UserFacingProblem, describeError, isAbort, isSessionEndedMessage, userErrorMessage } = require("./user-facing-error.ts");
const { parseClientDefectReport } = require("@xmatrix/protocol");
const { capturedDiagnosticPosts } = require("./diagnostic-posts-test-capture.cjs");

const action = "Couldn't load transfer proposals";
const api = (input) => new XMatrixApiError({ message: "Request failed (500)", status: 500, ...input });

test("a request its caller cancelled is not a failure to show", () => {
  assert.equal(describeError(new DOMException("signal is aborted without reason", "AbortError"), action), null);
  assert.equal(describeError(Object.assign(new Error("x"), { name: "CancelledError" }), action), null);
  assert.equal(describeError(null, action), null);
  assert.equal(userErrorMessage(undefined, action), null);
});

test("browser and runtime errors never reach the screen", (t) => {
  t.mock.method(console, "error", () => {});
  for (const raw of [new TypeError("Failed to fetch"), new SyntaxError("Unexpected token '<'"), new Error("Invalid invocation page")]) {
    const shown = describeError(raw, action);
    assert.doesNotMatch(shown.message, new RegExp(raw.message.replace(/[()']/g, ".")));
    assert.equal(shown.message, "Couldn't load transfer proposals. Something went wrong. Try again, and report it if it keeps happening.");
  }
});

test("transient failures say what to do and can be retried", () => {
  assert.deepEqual(describeError(api({ status: 0, code: "network_error", message: "Failed to fetch", retryable: true }), action), {
    message: "Couldn't load transfer proposals. Check your connection and try again.", retryable: true, reference: "network_error",
  });
  const busy = describeError(api({ status: 503, code: "postgres_unavailable", message: "xMatrix is briefly unavailable; try again", retryable: true }), action);
  assert.equal(busy.message, "Couldn't load transfer proposals. xMatrix is busy right now. Try again in a moment.");
  assert.equal(busy.retryable, true);
  assert.match(describeError(api({ status: 504, message: "xMatrix hub did not respond in time." }), action).message, /took too long/);
  assert.match(describeError(new DOMException("Request exceeded its deadline", "TimeoutError"), action).message, /took too long/);
});

test("generic Hub rejections are told by category, not by their developer wording", () => {
  assert.equal(describeError(api({ status: 409, code: "conflict", message: "membership version conflict" }), action).message,
    "Couldn't load transfer proposals. It changed in the meantime. Refresh and try again.");
  assert.equal(describeError(api({ status: 403, code: "forbidden", message: "Instance owner mismatch" }), action).message,
    "Couldn't load transfer proposals. You don't have permission to do this.");
  assert.equal(describeError(api({ status: 404, code: "not_found", message: "runtime entity not found" }), action).message,
    "Couldn't load transfer proposals. It may have been deleted, or you no longer have access.");
  assert.equal(describeError(api({ status: 401, message: "Invalid or expired auth token" }), action).message,
    "Couldn't load transfer proposals. Your session has ended. Sign in again.");
  assert.equal(describeError(api({ status: 500, code: "internal_error", message: "Internal error" }), action).reference, "internal_error");
});

test("a specific Hub rejection keeps its own reason; a bare code does not", () => {
  assert.equal(describeError(api({ status: 409, code: "space_exists", message: "space id already exists" }), action).message,
    "Couldn't load transfer proposals. Space id already exists.");
  assert.equal(describeError(api({ status: 403, code: "page_edit_forbidden", message: "page_edit_forbidden" }), action).message,
    "Couldn't load transfer proposals. You don't have permission to do this.");
});

test("client sentences and desktop refusals are shown as written", () => {
  assert.deepEqual(describeError(new UserFacingProblem("Sign in before inviting members"), "Couldn't send the invite"), {
    message: "Couldn't send the invite. Sign in before inviting members.", retryable: false,
  });
  assert.equal(describeError(new Error("Error invoking remote method 'desktop:add-workspace': Error: Workspace path is not a directory"),
    "Couldn't add the folder").message, "Couldn't add the folder. Workspace path is not a directory.");
});

test("a response missing what it promised is a reported defect", () => {
  const shown = describeError(unexpectedResponse("The Automation"), "Couldn't update the Automation");
  assert.equal(shown.reference, "unexpected_response");
  assert.match(shown.message, /Something went wrong on our side/);
});

test("a transient failure the retry policy gave up on says it is no longer passing", () => {
  const { shouldRetryXMatrixQuery } = require("./query/api-client.ts");
  const outage = api({ status: 503, code: "postgres_unavailable", message: "x", retryable: true });
  assert.equal(shouldRetryXMatrixQuery(0, outage), true);
  assert.equal(shouldRetryXMatrixQuery(2, outage), false);
  assert.match(describeError(outage, action).message, /still unavailable after several tries/);
  const offline = api({ status: 0, code: "network_error", message: "Failed to fetch", retryable: true });
  shouldRetryXMatrixQuery(2, offline);
  assert.match(describeError(offline, action).message, /still can't be reached/);
});

test("an internal failure carries the Hub's report so a person can quote it", async () => {
  const { errorFromResponse } = require("./query/api-client.ts");
  const failure = await errorFromResponse(Response.json(
    { error: "Internal error", code: "internal_error", retryable: false, reference: "0123456789abcdef0123456789abcdef" },
    { status: 500 }));
  assert.deepEqual(describeError(failure, action), {
    message: "Couldn't load transfer proposals. Something went wrong on our side. Try again, and report it if it keeps happening.",
    retryable: true, reference: "internal_error", report: "0123456789abcdef0123456789abcdef",
  });
});

test("browser defect forwarding stays silent by default until diagnostics are opted in", async (t) => {
  const { reportClientDefect } = require("./client-defect-report.ts");
  const sent = capturedDiagnosticPosts(t, { diagnosticsEnabled: false });
  reportClientDefect("Couldn't load default-off", new Error("Silent when not opted in"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 0);
});

test("browser defect forwarding preserves the first Safari and Firefox frame for the Worker parser", async (t) => {
  const { reportClientDefect } = require("./client-defect-report.ts");
  const sent = capturedDiagnosticPosts(t);
  for (const [engine, stack] of [
    ["Safari", "load@https://xmatrix.sh/app.js:10:20"],
    ["Firefox", "load@https://xmatrix.sh/app.js:10:20\n@https://xmatrix.sh/index.js:1:2"],
    ["Chrome", "Error: SENTINEL private message body\n    at load (https://xmatrix.sh/app.js:10:20)"],
  ]) {
    const error = new Error("SENTINEL private message body");
    error.stack = stack;
    reportClientDefect("Couldn't load " + engine, error);
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 3);
  const reportingRequire = require("node:module").createRequire(require.resolve("@xmatrix/protocol/error-reporting"));
  const { createStackParser } = reportingRequire("@sentry/core");
  const { nodeStackLineParser } = reportingRequire("@sentry/core/server");
  const parseWorkerStack = createStackParser(nodeStackLineParser());
  for (const body of sent) {
    // Privacy contract: what the error said never leaves the browser, only its class and code locations.
    assert.ok(!JSON.stringify(body).includes("SENTINEL"));
    assert.ok(parseClientDefectReport({ ...body, action: "That didn't work" }), "the Worker accepts what the browser sends");
    assert.match(body.stack, /^    at load \(https:\/\/xmatrix\.sh\/app\.js:10:20\)/);
    const frames = parseWorkerStack(body.name + ": \n" + body.stack);
    assert.equal(frames.at(-1).filename, "https://xmatrix.sh/app.js");
    assert.equal(frames.at(-1).lineno, 10);
    assert.equal(frames.at(-1).colno, 20);
  }
});

test("a specific headline is shown, and only its action from the closed set is reported", async (t) => {
  t.mock.method(console, "error", () => {});
  const sent = capturedDiagnosticPosts(t);
  assert.equal(userErrorMessage(new TypeError("Cannot read properties of undefined"), "Couldn't connect the app",
    "Couldn't connect private-account"),
  "Couldn't connect private-account. Something went wrong. Try again, and report it if it keeps happening.");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].action, "Couldn't connect the app");
});

test("401 session failures flag requiresSignIn and avoid double-prefixing UserFacingProblem headlines", () => {
  const expired = describeError(api({ status: 401, message: "Invalid or expired auth token" }), "Couldn't send the message");
  assert.equal(expired.message, "Couldn't send the message. Your session has ended. Sign in again.");
  assert.equal(expired.retryable, false);
  assert.equal(expired.requiresSignIn, true);
  assert.equal(isSessionEndedMessage(expired.message), true);
  assert.equal(isSessionEndedMessage("Couldn't send the message. Check your connection and try again."), false);

  const alreadyHeadlined = describeError(
    new UserFacingProblem("Couldn't send the message. Opening send was interrupted. Press ⌘/Ctrl+Enter to retry the first save.", true),
    "Couldn't send the message",
  );
  assert.equal(
    alreadyHeadlined.message,
    "Couldn't send the message. Opening send was interrupted. Press ⌘/Ctrl+Enter to retry the first save.",
  );
  assert.equal(alreadyHeadlined.retryable, true);
  assert.equal(alreadyHeadlined.requiresSignIn, undefined);
});

test("XMATRIX-WEB-1F: dropped live editing connection is a retryable UserFacingProblem, not a browser defect", async (t) => {
  const { UserFacingProblem } = require("./user-facing-error.ts");
  const fs = require("node:fs");
  const path = require("node:path");
  const sent = capturedDiagnosticPosts(t);
  const problem = new UserFacingProblem("The live editing connection dropped before saving. Try again.", true);
  assert.deepEqual(describeError(problem, "That didn't work"), {
    message: "That didn't work. The live editing connection dropped before saving. Try again.",
    retryable: true,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 0, "dropped live editing connection must not report a browser defect");
  const editorSrc = fs.readFileSync(path.resolve(__dirname, "../components/dashboard/live-block-session.ts"), "utf8");
  assert.doesNotMatch(editorSrc, /throw new Error\("Live editing connection dropped before saving"\)/);
  assert.match(editorSrc, /throw new UserFacingProblem\("The live editing connection dropped before saving\. Try again\.", true\)/);
});

test("XMATRIX-WEB-1Q: TanStack Query CancelledError from removeQueries is treated as an abort, not a browser defect", async (t) => {
  const { QueryClient } = require("@tanstack/react-query");
  const errorLog = t.mock.method(console, "error", () => {});
  const sent = capturedDiagnosticPosts(t);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  try {
    const pending = client.fetchQuery({
      queryKey: ["message-history", "ch-1"],
      queryFn: () => new Promise(() => {}),
    });
    client.removeQueries({ queryKey: ["message-history", "ch-1"] });
    const cancelled = await pending.catch((err) => err);
    assert.ok(cancelled instanceof Error);
    assert.equal(cancelled.name, "Error", "query-core CancelledError inherits Error.name");
    assert.equal(isAbort(cancelled), true);
    assert.equal(describeError(cancelled, "Couldn't load messages"), null);
    assert.equal(userErrorMessage(cancelled, "Couldn't load messages"), null);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(errorLog.mock.callCount(), 0);
    assert.equal(sent.length, 0);
  } finally {
    client.clear();
  }
});

test("XMATRIX-WEB-1S: a message send past its deadline is unconfirmed, not a browser defect", async (t) => {
  const { MessageSendDeadlineError, isMessageSendDeadlineError } = require("./relay-v2/message-send-deadline.ts");
  const errorLog = t.mock.method(console, "error", () => {});
  const sent = capturedDiagnosticPosts(t);
  const deadline = new MessageSendDeadlineError();
  assert.deepEqual(describeError(deadline, "Couldn't send the message"), {
    message: "Couldn't confirm the message was sent. It may or may not have been written; sending it again is safe.",
    retryable: true,
  });
  // A deadline error from another chunk or realm keeps its name but not its
  // constructor identity; it must not fall through to the defect path either.
  const foreign = Object.assign(new Error("Message send exceeded its deadline"), { name: "MessageSendDeadlineError" });
  assert.equal(isMessageSendDeadlineError(foreign), true);
  assert.equal(describeError(foreign, "Couldn't send the message").retryable, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(errorLog.mock.callCount(), 0);
  assert.equal(sent.length, 0, "an unconfirmed send must not report a browser defect");
});
