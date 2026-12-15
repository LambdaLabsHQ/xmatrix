import assert from "node:assert/strict";
import { test } from "node:test";
import { sendErrorReports } from "@xmatrix/protocol/error-reporting";

import { AgentLaunchHandoverUnavailable } from "../src/agent-launch-coordinator-wake.ts";
import { presenceRests, reconcileIdleSleeps } from "../src/instance-idle-sleep.ts";
import { channelInstanceSession, recordingAgentInstancePort } from "./support/agent-instance-port.mjs";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";

/**
 * Idle sleep is the Hub's decision (docs/instance-sleep.md): a Run's presence
 * starts and withdraws its due time, the Channel coordinator issues the sleep
 * when it falls due, and the daemon checks its own facts before acting.
 */
test("a Run rests only while it is not busy, runs no turn and waits on nothing", () => {
  assert.equal(presenceRests("idle", undefined), true);
  assert.equal(presenceRests("online", { status: "idle" }), true);
  assert.equal(presenceRests("busy", { status: "idle" }), false);
  assert.equal(presenceRests("idle", { status: "running" }), false);
  assert.equal(presenceRests("idle", { status: "idle", waiting: { kind: "background", count: 1, sinceMillis: 1 } }), false);
  assert.equal(presenceRests(undefined, undefined), false);
});

test("presence starts and withdraws the sleep only when its rest state or turn changes", async () => {
  const marks = [];
  const { port } = recordingAgentInstancePort({ markResting: async (input) => { marks.push(input); } });
  const session = { ...channelInstanceSession(), run: { ...channelInstanceSession().run, runId: "run-1", instanceStatus: "idle" } };
  const presence = (status, runtimeState) => port.execute(session, { type: "presence_update", status, runtimeState });
  await presence("idle", { status: "idle", updatedAtMillis: 1 });
  await presence("idle", { status: "idle", updatedAtMillis: 1 });
  assert.deepEqual(marks.map((mark) => mark.resting), [true], "a repeated presence costs nothing");
  await presence("busy", { status: "running", updatedAtMillis: 2 });
  await presence("idle", { status: "idle", updatedAtMillis: 3 });
  assert.deepEqual(marks.map((mark) => mark.resting), [true, false, true]);
  assert.deepEqual(marks[0], { runId: "run-1", channelId: "channel", ownerUserId: "owner", resting: true });
});

// HUB-8V: markResting wakes the Launch coordinator; a retryable handover 503
// must warn (no Error console arg) so CaptureConsole does not reopen the issue.
test("XMATRIX-HUB-8V: retryable rest-state handover failure warns without a Hub error", async t => {
  const warned = t.mock.method(console, "warn", () => {});
  const errored = t.mock.method(console, "error", () => {});
  const { port } = recordingAgentInstancePort({
    markResting: async () => {
      throw new AgentLaunchHandoverUnavailable(undefined,
        new Error("internal error; reference = nm9thtj8c51s5kdbenlojicn"));
    },
  });
  const session = { ...channelInstanceSession(), run: { ...channelInstanceSession().run, runId: "run-8v", instanceStatus: "idle" } };
  await port.execute(session, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  assert.equal(errored.mock.calls.length, 0, "retryable handover must not console.error");
  assert.equal(warned.mock.calls.length, 1);
  assert.equal(warned.mock.calls[0].arguments[0], "Run rest state could not be recorded");
  assert.deepEqual(warned.mock.calls[0].arguments[1], {
    runId: "run-8v",
    code: "agent_launch_handover_unavailable",
    errorClass: "AgentLaunchHandoverUnavailable",
  });
  assert.equal(warned.mock.calls[0].arguments.length, 2, "Error object must not be a console argument");
});

// XMATRIX-HUB-G6: non-retryable database failures in recordResting must preserve
// the real exception, SQLSTATE, and bounded database failure evidence via structured
// diagnostics (no synthetic console.error that discards them, no PII leak) and allow
// the next unchanged presence to retry.
test("XMATRIX-HUB-G6: non-retryable rest-state database failure reports structured diagnostic evidence and allows retry", async t => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const errored = t.mock.method(console, "error", () => {});
  const dbError = Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
  dbError.stack = "error: canceling statement due to lock timeout\n    at markRunResting (index.js:455:1)";
  const database = createDiagnosticDatabase({
    connectionString: "postgres://unused.invalid/test",
    shardId: "shard-0",
    clientFactory: () => ({
      async connect() {},
      async end() {},
      async query(input) {
        if (typeof input === "object" && input.text === "SELECT fail") throw dbError;
        return { rows: [], rowCount: 0 };
      },
    }),
  });
  let calls = 0;
  const { port } = recordingAgentInstancePort({
    markResting: async () => {
      calls += 1;
      if (calls === 1) {
        return database.transaction(
          { requestId: "rest-g6", operation: "runtime.idle-sleep.mark" },
          tx => tx.query({ name: "runtime_idle_sleep_run_lock_v1", text: "SELECT fail", maxRows: 1 }),
        );
      }
      return { idleSleepAt: "2026-12-15T12:00:00.000Z", started: true };
    },
  });
  const session = { ...channelInstanceSession(), run: { ...channelInstanceSession().run, runId: "private-run-g6", instanceStatus: "idle" } };
  await port.execute(session, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  assert.equal(errored.mock.calls.length, 0, "must not emit synthetic console.error duplicate");
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1);
  assert.equal(events[0].tags.operation, "runtime.idle_sleep.record_resting");
  const attempt = JSON.parse(events[0].extra.database_failure_1);
  assert.equal(attempt.operation, "runtime.idle-sleep.mark");
  assert.equal(attempt.queryName, "runtime_idle_sleep_run_lock_v1");
  assert.equal(attempt.code, "55P03");
  assert.doesNotMatch(JSON.stringify(events[0]), /private-run-g6/u);

  // Because the failed observation was forgotten, the next unchanged presence retries.
  await port.execute(session, { type: "presence_update", status: "idle", runtimeState: { status: "idle", updatedAtMillis: 1 } });
  assert.equal(calls, 2);
});

test("reconcileIdleSleeps reads due runs as single_read and replays 55P03 on defer and clear updates (XMATRIX-HUB-G6)", async () => {
  const contexts = [];
  let deferAttempts = 0;
  let clearAttempts = 0;
  const database = {
    async transaction(context, callback) {
      contexts.push(context);
      return callback({
        async query(input) {
          if (input.name === "runtime_idle_sleep_due_v4") {
            return [
              {
                run_id: "ch:1#1", owner_user_id: "owner", status: "running",
                metadata_json: { machineId: "m1", executionKey: "e1" },
                idle_sleep_at: "2026-12-15T11:00:00.000Z", instance_id: "ch:1",
                co_writing_until: "2026-12-16T11:00:00.000Z",
              },
              {
                run_id: "ch:2#1", owner_user_id: "owner", status: "running",
                metadata_json: { machineId: "m1", executionKey: "e2" },
                idle_sleep_at: "2026-12-15T11:00:00.000Z", instance_id: "ch:2",
                co_writing_until: null,
              },
            ];
          }
          if (input.name === "runtime_idle_sleep_defer_v1") {
            deferAttempts += 1;
            if (deferAttempts === 1) throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
            return [];
          }
          if (input.name === "runtime_idle_sleep_clear_v2") {
            clearAttempts += 1;
            if (clearAttempts === 1) throw Object.assign(new Error("canceling statement due to lock timeout"), { code: "55P03" });
            return [];
          }
          return [];
        },
      });
    },
  };
  const issued = [];
  await reconcileIdleSleeps({}, database, "ch", async cmd => { issued.push(cmd); });
  assert.equal(contexts[0].operation, "runtime.idle-sleep.due");
  assert.equal(contexts[0].statement, "single_read");
  assert.equal(deferAttempts, 2);
  assert.equal(clearAttempts, 2);
  assert.equal(issued.length, 1);
});
