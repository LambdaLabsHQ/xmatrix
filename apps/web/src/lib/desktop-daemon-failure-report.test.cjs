const assert = require("node:assert/strict");
const test = require("node:test");

require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { parseDesktopDaemonFailureReport } = require("@xmatrix/protocol");
const { reportDesktopDaemonFailure } = require("./desktop-daemon-failure-report.ts");
const { capturedDiagnosticPosts } = require("./diagnostic-posts-test-capture.cjs");

// Privacy contract (docs/guide/privacy.md): the CLI's last lines leave the
// machine only when the person presses Send on the failure card. The opted-in
// automatic report is its declared fields alone, which the Hub accepts.
const SENTINEL = "SENTINEL /Users/ada/private-project: permission denied";
const app = { platform: "darwin", version: "1.0.540" };

test("the automatic report never carries the CLI's lines; the person's Send does", async (t) => {
  const sent = capturedDiagnosticPosts(t);
  const failure = { stage: "exit", exitCode: 1, detail: SENTINEL };
  reportDesktopDaemonFailure("token", failure, app);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 1);
  assert.ok(!JSON.stringify(sent[0]).includes("SENTINEL"));
  assert.deepEqual(parseDesktopDaemonFailureReport(sent[0]), { stage: "exit", exitCode: 1, platform: "darwin", appVersion: "1.0.540" });

  // The automatic report does not stand in for the person's own.
  reportDesktopDaemonFailure("token", failure, app, { explicit: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 2);
  assert.equal(parseDesktopDaemonFailureReport(sent[1])?.detail, SENTINEL);
});

test("failure deduplication stays bounded across long-lived sessions", async (t) => {
  const sent = [];
  t.mock.method(global, "fetch", async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response("{}", { status: 202, headers: { "content-type": "application/json" } });
  });
  for (let index = 0; index < 65; index += 1) {
    reportDesktopDaemonFailure("token", { stage: "exit", exitCode: 1, detail: `bounded-${index}` }, app, { explicit: true });
  }
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 65);
  // The newest entry is still deduplicated; the oldest was evicted past the cap.
  reportDesktopDaemonFailure("token", { stage: "exit", exitCode: 1, detail: "bounded-64" }, app, { explicit: true });
  reportDesktopDaemonFailure("token", { stage: "exit", exitCode: 1, detail: "bounded-0" }, app, { explicit: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 66);
});
