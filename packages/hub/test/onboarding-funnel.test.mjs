import assert from "node:assert/strict";
import test from "node:test";
import { desktopDaemonFailureDataPoint, onboardingStepDataPoint } from "../src/index-routes-onboarding-funnel.ts";

test("a counted step carries the person's keyed hash and the step, where and on what, nothing else", async () => {
  const point = await onboardingStepDataPoint({ step: "command_copied", surface: "welcome", device: "phone" }, "user-1", "key");
  assert.match(point.indexes[0], /^[0-9a-f]{16}$/u);
  assert.notEqual(point.indexes[0], "user-1");
  assert.deepEqual(point.blobs.slice(0, 5), ["onboarding", "phone", "onboarding_step", "command_copied", "welcome"]);
  // No agent, Space, conversation or run rides along.
  assert.deepEqual(point.blobs.slice(5), ["unknown", "unknown", "unknown", "unknown", "unknown"]);
  const starter = await onboardingStepDataPoint({ step: "starter_chosen", surface: "welcome", device: "desktop_app", starter: "plan" },
    "user-1", "key");
  assert.equal(starter.blobs[3], "starter_chosen:plan");
  assert.equal(starter.indexes[0], point.indexes[0], "one person is one hash");
});

test("a failed daemon start carries the stage, App version, exit code and the CLI's last lines the person sent", async () => {
  const point = await desktopDaemonFailureDataPoint({ stage: "exit", exitCode: 1, detail: "Error: daemon.lock: Permission denied",
    platform: "darwin", appVersion: "1.0.540" }, "user-1", "key");
  assert.match(point.indexes[0], /^[0-9a-f]{16}$/u);
  assert.deepEqual(point.blobs.slice(0, 5), ["desktop", "darwin", "daemon_start_failed", "exit", "1.0.540"]);
  assert.equal(point.blobs[10], "Error: daemon.lock: Permission denied");
  assert.equal(point.doubles[2], 1);
  // The automatic report has no lines: the blob stays empty.
  const automatic = await desktopDaemonFailureDataPoint({ stage: "cli_install", platform: "win32", appVersion: "1.0.540" },
    "user-1", "key");
  assert.equal(automatic.blobs[10], "");
  assert.equal(automatic.doubles[2], -1);
});

test("an app start carries the device, whether it painted from this device's cache, and each stage it reached", async () => {
  const { startupTimingDataPoint } = await import("../src/index-routes-onboarding-funnel.ts");
  const point = await startupTimingDataPoint({ device: "phone", cache: "warm", shell: 180, signedIn: 640, list: 900 }, "user-1", "key");
  assert.match(point.indexes[0], /^[0-9a-f]{16}$/u);
  assert.deepEqual(point.blobs.slice(0, 4), ["startup", "phone", "startup_timing", "warm"]);
  assert.deepEqual(point.doubles.slice(2), [180, 640, 900, -1, -1, -1, -1, -1]);
});

test("channelSwitchTimingDataPoint and recordChannelOpenObservation record version, scale bucket, and phase wall times without entity ids", async () => {
  const { channelSwitchTimingDataPoint } = await import("../src/index-routes-onboarding-funnel.ts");
  const { createChannelOpenPhaseMetrics, recordChannelOpenObservation } = await import("../src/channel-open-observability.ts");

  const point = await channelSwitchTimingDataPoint(
    {
      device: "desktop_app",
      cache: "preload",
      visibleMs: 36,
      messagesMs: 24,
      appVersion: "5.1.29-beta.25",
      scale: "xlarge",
    },
    "user-1",
    "key",
  );
  assert.match(point.indexes[0], /^[0-9a-f]{16}$/u);
  assert.deepEqual(point.blobs.slice(0, 5), ["channel", "desktop_app", "channel_switch_timing", "preload", "5.1.29-beta.25"]);
  assert.deepEqual(point.blobs.slice(5, 10), ["unknown", "unknown", "unknown", "unknown", "unknown"]);
  assert.equal(point.blobs[10], "xlarge");
  assert.deepEqual(point.doubles.slice(1), [36, 36, 24]);

  const written = [];
  const metrics = createChannelOpenPhaseMetrics("initial");
  metrics.authParseWallMs = 3;
  metrics.historyWallMs = 22;
  metrics.bundleWallMs = 14;
  metrics.privateResultsWallMs = 95;
  metrics.privateRefsFirstWallMs = 12;
  metrics.privateObjectsWallMs = 70;
  metrics.privateRefsReauthWallMs = 11;
  metrics.editsAndPagesWallMs = 11;
  metrics.sidecarsWallMs = 9;
  metrics.revocationWallMs = 2;
  metrics.historyRowCount = 50;
  metrics.privateResultCount = 2;
  recordChannelOpenObservation(
    {
      RELAY_AUTHORITY_OBSERVABILITY_ENABLED: "true",
      CF_VERSION_METADATA: { id: "hub-ver-1" },
      RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (dp) => written.push(dp) },
    },
    { outcome: "ok", totalWallMs: 130, metrics },
  );
  assert.equal(written.length, 1);
  assert.deepEqual(written[0].indexes, ["channel_open_observability_v1"]);
  assert.deepEqual(written[0].blobs, ["ok", "hub-ver-1", "initial"]);
  // Modeled DAG: auth(3) + max(22 + 11, 22 + 95, 9) + revoc(2) = 122 ms -> unaccounted = 130 - 122 = 8 ms.
  assert.deepEqual(written[0].doubles, [130, 22, 14, 95, 11, 0, 0, 50, 2, 12, 70, 11, 3, 2, 9, 8]);
});
