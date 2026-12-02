import assert from "node:assert/strict";
import test from "node:test";
import {
  extractChannelsFromPayload,
  hasBetaQaSecrets,
  redactConnectTokens,
  redactSecrets,
  renderBetaWalkthroughSummary,
  resolveChannelPathFromCatalog,
  shouldRunForProductionReleaseTitle,
} from "./beta-ui-walkthrough.mjs";

test("hasBetaQaSecrets detects missing secrets cleanly without echoing values", () => {
  assert.deepEqual(hasBetaQaSecrets({}), {
    ok: false,
    missing: ["BETA_QA_EMAIL", "BETA_QA_PASSWORD", "BETA_QA_CHANNEL_ID"],
  });
  assert.deepEqual(
    hasBetaQaSecrets({
      BETA_QA_EMAIL: "qa@example.test",
      BETA_QA_PASSWORD: "secret",
      BETA_QA_CHANNEL_ID: "   ",
    }),
    {
      ok: false,
      missing: ["BETA_QA_CHANNEL_ID"],
    },
  );
  assert.deepEqual(
    hasBetaQaSecrets({
      BETA_QA_EMAIL: "qa@example.test",
      BETA_QA_PASSWORD: "secret",
      BETA_QA_CHANNEL_ID: "chan-1",
    }),
    { ok: true, missing: [] },
  );
});

test("shouldRunForProductionReleaseTitle matches only successful web beta releases", () => {
  assert.equal(shouldRunForProductionReleaseTitle("Production Release xmatrix-v4.16.1-beta.92 web", "success"), true);
  assert.equal(shouldRunForProductionReleaseTitle("Production Release xmatrix-v4.16.1-beta.92 hub,web", "success"), true);
  assert.equal(shouldRunForProductionReleaseTitle("Production Release xmatrix-v4.16.1-beta.91 hub", "success"), false);
  assert.equal(shouldRunForProductionReleaseTitle("Production Release xmatrix-v4.16.1-beta.90 cli", "success"), false);
  assert.equal(shouldRunForProductionReleaseTitle("Production Release xmatrix-v4.16.1 web", "success"), false);
  assert.equal(shouldRunForProductionReleaseTitle("Production Release xmatrix-v4.16.1-beta.92 web", "failure"), false);
});

test("redactSecrets scrubs email and password occurrences from error text", () => {
  const scrubbed = redactSecrets(
    "Login failed for qa@example.test with password=SuperSecret123!",
    ["qa@example.test", "SuperSecret123!"],
  );
  assert.equal(scrubbed, "Login failed for [REDACTED] with password=[REDACTED]");
});

test("redactConnectTokens redacts --connect and -Connect pairing tokens across spaces and newlines", () => {
  assert.equal(
    redactConnectTokens("curl -fsSL https://xmatrix.sh/install.sh | bash -s -- --connect\n09b0c0c7eeee44f58f331d3751648522"),
    "curl -fsSL https://xmatrix.sh/install.sh | bash -s -- --connect\n[REDACTED]",
  );
  assert.equal(
    redactConnectTokens("irm https://xmatrix.sh/install.ps1 | iex; xmatrix -Connect abcdef1234567890"),
    "irm https://xmatrix.sh/install.ps1 | iex; xmatrix -Connect [REDACTED]",
  );
  assert.equal(redactConnectTokens("ordinary --connect short"), "ordinary --connect short");
});

test("extractChannelsFromPayload normalizes channels, items, single channel, and array payloads", () => {
  assert.equal(extractChannelsFromPayload({ channels: [{ id: "c1" }] }).length, 1);
  assert.equal(extractChannelsFromPayload({ items: [{ id: "c2" }] }).length, 1);
  assert.equal(extractChannelsFromPayload({ channel: { id: "c3" } }).length, 1);
  assert.equal(extractChannelsFromPayload([{ id: "c4" }]).length, 1);
  assert.deepEqual(extractChannelsFromPayload(null), []);
});

test("resolveChannelPathFromCatalog builds the direct app route for the QA channel", () => {
  const path = resolveChannelPathFromCatalog(
    [
      { id: "c-other", spaceId: "s-1" },
      { id: "c-qa", spaceId: "s-qa" },
    ],
    "c-qa",
  );
  assert.equal(path, "/app/s-qa/channels/c-qa");
  assert.equal(resolveChannelPathFromCatalog([{ id: "c-other", spaceId: "s-1" }], "c-missing"), null);
});

test("renderBetaWalkthroughSummary handles both completed runs and graceful skips", () => {
  const skipped = renderBetaWalkthroughSummary({
    releaseLabel: "xmatrix-v4.16.1-beta.95",
    skippedReason: "missing secrets (BETA_QA_PASSWORD)",
  });
  assert.match(skipped, /Skipped cleanly: missing secrets \(BETA_QA_PASSWORD\)/u);

  const passed = renderBetaWalkthroughSummary({
    repo: "LambdaLabsHQ/xmatrix",
    runId: "12345",
    artifactName: "beta-ui-walkthrough-12345",
    artifactId: "77",
    releaseLabel: "xmatrix-v4.16.1-beta.95",
    manifest: {
      videos: { "1280": "beta-walkthrough-1280.webm", "390": "beta-walkthrough-390.webm" },
      steps: [
        { id: "beta-01-opened", label: "Open beta QA channel", width: 1280, screenshot: "beta-01-opened-1280.png", status: "passed" },
      ],
    },
  });
  assert.match(passed, /beta-walkthrough-1280\.webm/u);
  assert.match(passed, /beta-01-opened-1280\.png/u);
  assert.match(passed, /actions\/runs\/12345\/artifacts\/77/u);
});
