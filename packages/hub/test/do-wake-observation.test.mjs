import assert from "node:assert/strict";
import test from "node:test";
import {
  observeCellEvent,
  observeDaemonControlWait,
  observeSocketClose,
  timedScheduledStep,
} from "../src/do-wake-observation.ts";

function recordingEnv(enabled = "true") {
  const points = [];
  return {
    points,
    env: {
      RELAY_AUTHORITY_OBSERVABILITY_ENABLED: enabled,
      RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint: (point) => points.push(point) },
      CF_VERSION_METADATA: { id: "version-1" },
    },
  };
}

test("do-wake points are written only while relay observability is enabled", () => {
  const off = recordingEnv("false");
  observeSocketClose(off.env, { cell: "cell", socketKind: "daemon", code: 1006, wasClean: false });
  assert.equal(off.points.length, 0);

  const on = recordingEnv();
  observeSocketClose(on.env, { cell: "cell", socketKind: "daemon", code: 1006, wasClean: false, reason: "x".repeat(200) });
  assert.equal(on.points.length, 1);
  const [point] = on.points;
  assert.deepEqual(point.indexes, ["do_wake_v1"]);
  assert.deepEqual(point.blobs.slice(0, 5), ["socket_close", "version-1", "cell", "daemon", "unclean"]);
  assert.equal(point.blobs[5].length, 64, "a client-supplied close reason is bounded");
  assert.deepEqual(point.doubles, [1006, 1]);
});

test("a cell event names its interval and never fails when the dataset throws", () => {
  const { env, points } = recordingEnv();
  const original = Math.random;
  Math.random = () => 0;
  try {
    observeCellEvent(env, { cell: "cell", ingress: "socket_message", durationMs: 12, inFlight: 0, sinceLastEventMs: 900 });
  } finally {
    Math.random = original;
  }
  assert.equal(points.length, 1);
  assert.deepEqual(points[0].blobs, ["cell_event", "version-1", "cell", "socket_message"]);
  assert.deepEqual(points[0].doubles, [12, 0, 0, 900, 20]);

  const throwing = { ...env, RELAY_AUTHORITY_OBSERVABILITY_AE: { writeDataPoint() { throw new Error("full"); } } };
  assert.doesNotThrow(() => observeDaemonControlWait(throwing, { cell: "c", clientVersion: null, woken: false, durationMs: 1 }));
});

test("a daemon wait names a missing socket apart from an unnamed version", () => {
  const { env, points } = recordingEnv();
  observeDaemonControlWait(env, { cell: "c", clientVersion: null, woken: false, durationMs: 25_000 });
  observeDaemonControlWait(env, { cell: "c", clientVersion: "", woken: true, durationMs: 3 });
  observeDaemonControlWait(env, { cell: "c", clientVersion: "4.15.0", woken: false, durationMs: 25_000 });
  assert.deepEqual(points.map((point) => point.blobs.slice(3)), [["no_socket", "timeout"], ["unknown", "woken"],
    ["4.15.0", "timeout"]]);
});

test("a timed scheduled step records its duration and keeps the work's own outcome", async () => {
  const { env, points } = recordingEnv();
  assert.equal(await timedScheduledStep(env, "Pass", async () => 7), 7);
  await assert.rejects(timedScheduledStep(env, "Failing pass", async () => { throw new Error("boom"); }), /boom/);
  assert.deepEqual(points.map((point) => point.blobs), [["scheduled_step", "version-1", "Pass"],
    ["scheduled_step", "version-1", "Failing pass"]]);
});
