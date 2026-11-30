const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { deriveHarnessSignIn } = require("./harness-sign-in.tsx");

const op = (step, controlId = `ctrl-${step}`) => ({ controlId, step, startedAt: 1_000 });
const status = (controlId, state, extra = {}) => ({ controlId, status: state, ...extra });

test("deriveHarnessSignIn derives start, device_code prompt, retry, signed_in, failure, cancel, and queue errors purely", () => {
  // Idle
  assert.deepEqual(deriveHarnessSignIn({}, undefined, undefined, undefined, null), {
    activeOp: null, prompt: null, notice: null, terminalControlId: null, signedIn: false,
  });

  // Start running
  const startOp = op("start");
  assert.equal(deriveHarnessSignIn({ start: startOp }, status("ctrl-start", "running"), undefined, undefined, null).activeOp, startOp);

  // Start settled awaiting_user (device_code) -> prompt derived, not terminal
  const promptLogin = { state: "awaiting_user", flow: "device_code", verificationUri: "https://auth.example", userCode: "ABCD-1234" };
  const startPromptStatus = status("ctrl-start", "succeeded", { result: { login: promptLogin } });
  const awaiting = deriveHarnessSignIn({ start: startOp }, startPromptStatus, undefined, undefined, null);
  assert.deepEqual(awaiting, { activeOp: null, prompt: promptLogin, notice: null, terminalControlId: null, signedIn: false });

  // Finish running keeps prompt from startStatus without copying it into state
  const finishOp = op("finish");
  const finishing = deriveHarnessSignIn({ start: startOp, finish: finishOp }, startPromptStatus, status("ctrl-finish", "running"), undefined, null);
  assert.equal(finishing.activeOp, finishOp);
  assert.equal(finishing.prompt, promptLogin);
  assert.equal(finishing.notice, null);

  // Finish rejected bad code (awaiting_user) keeps prompt and surfaces error without becoming terminal
  const retryPrompt = { state: "awaiting_user", flow: "url_paste_code", verificationUri: "https://auth.example" };
  const badCode = deriveHarnessSignIn(
    { start: startOp, finish: finishOp },
    startPromptStatus,
    status("ctrl-finish", "failed", { error: "Bad code", result: { login: retryPrompt } }),
    undefined,
    null,
  );
  assert.deepEqual(badCode, {
    activeOp: null, prompt: retryPrompt, notice: { text: "Bad code", error: true }, terminalControlId: null, signedIn: false,
  });

  // Finish succeeded signed_in -> clears prompt, marks signedIn & terminal
  const done = deriveHarnessSignIn(
    { start: startOp, finish: finishOp },
    startPromptStatus,
    status("ctrl-finish", "succeeded", { result: { login: { state: "signed_in" } } }),
    undefined,
    null,
  );
  assert.deepEqual(done, {
    activeOp: null, prompt: null, notice: { text: "Signed in.", error: false }, terminalControlId: "ctrl-finish", signedIn: true,
  });

  // Start failed -> surfaces error + outputTail and becomes terminal
  const failedStart = deriveHarnessSignIn(
    { start: startOp },
    status("ctrl-start", "failed", { error: "No link", result: { outputTail: "stderr tail" } }),
    undefined,
    undefined,
    null,
  );
  assert.deepEqual(failedStart, {
    activeOp: null,
    prompt: null,
    notice: { text: "No link", error: true, outputTail: "stderr tail" },
    terminalControlId: "ctrl-start",
    signedIn: false,
  });

  // Cancel settled while start was still queued -> activeOp MUST be null (never fall back to queued start)
  const cancelOp = op("cancel");
  const cancelledQueued = deriveHarnessSignIn(
    { start: startOp, cancel: cancelOp },
    status("ctrl-start", "queued"),
    undefined,
    status("ctrl-cancel", "succeeded", { result: { login: { state: "cancelled" } } }),
    null,
  );
  assert.deepEqual(cancelledQueued, {
    activeOp: null, prompt: null, notice: null, terminalControlId: "ctrl-cancel", signedIn: false,
  });

  // Cancel settled after prompt -> clears prompt & notice, becomes terminal
  const cancelled = deriveHarnessSignIn(
    { start: startOp, cancel: cancelOp },
    startPromptStatus,
    undefined,
    status("ctrl-cancel", "succeeded", { result: { login: { state: "cancelled" } } }),
    null,
  );
  assert.deepEqual(cancelled, {
    activeOp: null, prompt: null, notice: null, terminalControlId: "ctrl-cancel", signedIn: false,
  });

  // Queue error takes precedence for notice
  const queuedErr = deriveHarnessSignIn({}, undefined, undefined, undefined, new Error("boom"));
  assert.equal(queuedErr.notice?.error, true);
  assert.ok(queuedErr.notice?.text.length > 0);
});
