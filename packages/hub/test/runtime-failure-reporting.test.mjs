import assert from "node:assert/strict";
import test from "node:test";
import { sendErrorReports, startErrorReporting } from "@xmatrix/protocol/error-reporting";
import { RuntimeSocketState } from "../src/runtime-transport/ordered-socket-dispatch.ts";
import { retryBeforeCommit } from "@xmatrix/db";
import { captureErrorReports, createDiagnosticDatabase, exceptionEvents } from "./support/error-reports.mjs";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";

test("unclassified socket failures retain bounded origin names in the Sentry envelope (XMATRIX-HUB-7H)", async () => {
  const envelopes = [];
  const fetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    envelopes.push(String(init.body));
    return new Response("{}", { status: 200 });
  };
  try {
    startErrorReporting({ dsn: "https://key@o1.ingest.us.sentry.io/2", release: "test", component: "hub" });
    const error = new Error("token=PRIVATE_SENTINEL");
    error.stack = [
      "Error: token=PRIVATE_SENTINEL",
      "    at verifySignedMachineDaemonCredential (index.js:10:2)",
      "    at async verifyMachineDaemonCredential (index.js:20:2)",
      "    at async PostgresMachineDaemonPort.refresh (index.js:30:2)",
      "    at async MachineDaemonRuntimeTransport.refresh (index.js:40:2)",
      "    at ignoredFifthFrame (index.js:50:2)",
    ].join("\n");
    const replies = [];
    const sockets = new RuntimeSocketState("test", (_id, message, failure) => ({ message, failure }), () => {});
    await sockets.answerOperation({ send: (raw) => replies.push(JSON.parse(raw)) }, "refresh", "Request failed",
      async () => { throw error; });
    await sendErrorReports();
    const events = envelopes.flatMap((body) => body.split("\n").map((line) => JSON.parse(line)))
      .filter((item) => item.event_id && item.exception);
    assert.equal(events.length, 1);
    assert.match(events[0].exception.values[0].value,
      /origin=verifySignedMachineDaemonCredential,verifyMachineDaemonCredential,PostgresMachineDaemonPort.refresh,MachineDaemonRuntimeTransport.refresh/u);
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE_SENTINEL|ignoredFifthFrame|\[Array\]/u);
    assert.equal(replies[0].failure.code, "runtime.session_failed");
    assert.equal(replies[0].failure.retryable, false);
    assert.doesNotMatch(JSON.stringify(replies), /PRIVATE_SENTINEL|verifySigned/u);
  } finally {
    globalThis.fetch = fetch;
  }
});

// The DB tests own transaction recovery. This boundary must retain the client's
// evidence in the one event actually sent, without publishing private errors.
test("unclassified runtime database failures retain phase and mapped origin once (XMATRIX-HUB-A6)", async (t) => {
  const envelopes = captureErrorReports(t);
  t.mock.method(console, "warn", () => {});
  const makeDriverError = (message, code) => {
    const err = Object.assign(new Error(message, {
      cause: new Error("PRIVATE_SENTINEL cause"),
    }), { code, detail: "PRIVATE_SENTINEL detail" });
    err.stack = [
      "DatabaseError: PRIVATE_SENTINEL",
      "PRIVATE_SENTINEL multiline SQL",
      "    at openTransaction (index.js:101:7)",
      "    at async PgAuthorityDatabaseSession.open (app:///index.js:202:9)",
      "    at privateFrame (https://user:PRIVATE_SENTINEL@example.test/index.js:1:2)",
    ].join("\n");
    return err;
  };
  let driverError = makeDriverError("PRIVATE_SENTINEL SQL and credentials", "22023");
  const calls = [];
  const database = createDiagnosticDatabase({ connectionString: "postgres://PRIVATE_SENTINEL", shardId: "shard-0",
    clientFactory: () => ({ connect: async () => {}, end: async () => {}, async query(input) {
      calls.push(input);
      if (input !== "ROLLBACK") throw driverError;
      return { rows: [] };
    } }) });
  const replies = [];
  const sockets = new RuntimeSocketState("test", (_id, message, failure) => ({ message, failure }), () => {});
  await sockets.answerOperation({ send: raw => replies.push(JSON.parse(raw)) }, "request", "Request failed",
    () => database.transaction({ requestId: "PRIVATE_SENTINEL", operation: "machine.report" }, async () => {
      assert.fail("an opening failure must not run the command");
    }));
  await sendErrorReports();
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1, "no second console-only issue");
  const [event] = events;
  assert.equal(event.tags.operation, "runtime.database");
  assert.equal(event.extra.diagnosticId, replies[0].failure.diagnosticId);
  const [attempt] = JSON.parse(event.extra.database_failure_attempts);
  assert.equal(attempt.operation, "machine.report");
  assert.equal(attempt.phase, "begin");
  assert.equal(attempt.queryName, "database_phase_begin_v1");
  assert.equal(attempt.code, "22023");
  assert.equal(event.extra.runtime_database_reason, "unclassified");
  const frames = event.exception.values[0].stacktrace.frames;
  assert.deepEqual(frames.map(({ filename, lineno }) => [filename, lineno]), [
    ["app:///index.js", 202], ["app:///index.js", 101],
  ]);
  const metadata = sentryEventMetadata({ tags: [{ key: "operation", value: event.tags.operation }], context: event.extra });
  assert.ok(metadata.includes("Capture operation: runtime.database"));
  assert.ok(metadata.some(line => line.startsWith("Database failure 1: machine.report · shard-0 · transaction · begin · database_phase_begin_v1 · 22023 ·")));
  assert.doesNotMatch(JSON.stringify(events), /PRIVATE_SENTINEL|postgres:\/\/|user:/u);
  assert.equal(calls.length, 2, "one failed BEGIN and one rollback, no blind replay");
  assert.equal(calls[1], "ROLLBACK");
  assert.equal(replies[0].failure.code, "runtime.session_failed");
  assert.equal(replies[0].failure.retryable, false);
  assert.doesNotMatch(JSON.stringify(replies), /machine.report|22023|PRIVATE_SENTINEL/u);
  // The same SQLSTATE can mean pool exhaustion or a provider internal error.
  // Distinguish exact documented messages without admitting arbitrary text.
  for (const [message, reason] of [
    ["Internal error.", "hyperdrive_internal"],
    ["Failed to acquire a connection from the pool.", "hyperdrive_pool_acquire"],
    ["Server connection attempt failed: connection_refused", "hyperdrive_connection_refused"],
    ["Internal error. PRIVATE_SENTINEL", "unclassified"],
  ]) {
    driverError = makeDriverError(message, "58000");
    await sockets.answerOperation({ send() {} }, "request", "Request failed",
      () => database.transaction({ requestId: "PRIVATE_SENTINEL", operation: "machine.report" }, async () => {}));
    await sendErrorReports();
    const latest = exceptionEvents(envelopes).at(-1);
    assert.equal(latest.extra.runtime_database_reason, reason);
    assert.ok(sentryEventMetadata({ context: latest.extra }).includes(`Runtime database reason: ${reason}`));
  }
  assert.equal(exceptionEvents(envelopes).length, 5, "different provider reasons are not deduplicated");
  assert.deepEqual(sentryEventMetadata({ context: { runtime_database_reason: "PRIVATE_SENTINEL" } }), []);
  assert.doesNotMatch(JSON.stringify(exceptionEvents(envelopes)), /PRIVATE_SENTINEL/u);
});

// XMATRIX-HUB-7J/8Y: a retryable outage on a socket logged two console-only
// errors (authority rejection, failure stage) and dropped the database evidence.
test("a retryable database outage on a socket is reported once, with its evidence (XMATRIX-HUB-7J/8Y)", async (t) => {
  const envelopes = captureErrorReports(t);
  const errors = [];
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", (...args) => { errors.push(args[0]); });
  // A Hyperdrive stall: the query is sent and its answer never arrives.
  const stalled = { connect: async () => {}, end: async () => {}, async query(input) {
    if (typeof input === "object" && /PRIVATE_SENTINEL_TABLE/u.test(input.text)) throw new Error("Query read timeout");
    return { rows: [{ backend_pid: 1, configured: "" }] };
  } };
  const database = createDiagnosticDatabase({ shardId: "shard-0", clientFactory: () => stalled,
    connectionString: "postgres://PRIVATE_SENTINEL" });
  const connect = () => database.transaction({ requestId: "PRIVATE_SENTINEL", operation: "agent.connect" }, tx =>
    tx.query({ name: "agent_connect_v1", text: "SELECT 1 FROM PRIVATE_SENTINEL_TABLE", maxRows: 1 }));
  const replies = [];
  const agentSocket = { send(raw) { replies.push(JSON.parse(raw)); } };
  await new RuntimeSocketState("agent", (_id, message, failure) => ({ message, failure }), () => {})
    .answerOperation(agentSocket, "connect", "Connect failed", connect, () => "relay.authenticate");
  await sendErrorReports();
  assert.equal(replies[0].failure.code, "postgres_runtime_unavailable");
  assert.equal(replies[0].failure.retryable, true, "the client redials");
  const events = exceptionEvents(envelopes);
  assert.equal(events.length, 1, "one report, not a console line per layer");
  assert.equal(events[0].tags.operation, "runtime.database");
  assert.equal(events[0].extra.diagnosticId, replies[0].failure.diagnosticId);
  assert.equal(JSON.parse(events[0].extra.database_failure_attempts)[0].queryName, "agent_connect_v1");
  assert.deepEqual(errors, [], "the authority rejection and failure stage only warn");
  assert.doesNotMatch(JSON.stringify([events, replies]), /PRIVATE_SENTINEL/u);
});

// HUB-BQ: the common code erased whether each fresh attempt was terminated
// by pg or answered with Hyperdrive's explicit egress-severed message.
test("connection termination reports retain each attempt's fixed driver reason (HUB-BQ)", async (t) => {
  t.mock.method(console, "warn", () => {});
  const messages = ["Connection terminated", "Connection terminated unexpectedly",
    "Egress connection severed outside of Hyperdrive", "Connection terminated PRIVATE_SENTINEL"];
  const reasons = ["pg_connection_terminated", "pg_connection_terminated_unexpectedly", "hyperdrive_egress_severed", undefined];
  for (let index = 0; index < messages.length; index++) {
    const envelopes = captureErrorReports(t);
    let opened = 0;
    let closed = 0;
    const database = createDiagnosticDatabase({ connectionString: "postgres://PRIVATE_SENTINEL", shardId: `termination-${index}`,
      clientFactory: () => {
        const attempt = opened++;
        return { connect: async () => {}, end: async () => { closed++; }, async query() {
          const failure = Object.assign(new Error(messages[(index + attempt) % messages.length], {
            cause: new Error("PRIVATE_SENTINEL cause"),
          }), { code: reasons[(index + attempt) % reasons.length] ? (index % 2 ? undefined : "58000") : "CONNECTION_TERMINATED",
            detail: "PRIVATE_SENTINEL detail" });
          // Distinct uploaded call sites avoid Sentry's adjacent-event dedupe.
          failure.stack = `Error: PRIVATE_SENTINEL\n    at openTransaction (index.js:${100 + index}:7)`;
          throw failure;
        } };
      } });
    const replies = [];
    await new RuntimeSocketState("test", (_id, message, failure) => ({ message, failure }), () => {})
      .answerOperation({ send: raw => replies.push(JSON.parse(raw)) }, "report", "Report failed",
        () => retryBeforeCommit(() => database.transaction({ requestId: "PRIVATE_SENTINEL", operation: "machine-control.report" },
          async () => { assert.fail("no command may run after a failed opening"); })));
    await sendErrorReports();
    assert.equal(opened, 2, "one fresh-session replay only");
    assert.equal(closed, 2, "both failed sessions close");
    assert.equal(replies[0].failure.code, "postgres_runtime_unavailable");
    assert.equal(replies[0].failure.retryable, true, "a recorded connection loss is an outage, not a permanent refusal");
    const events = exceptionEvents(envelopes);
    assert.equal(events.length, 1, "each exhausted command produces one event");
    const event = events.at(-1);
    const attempts = JSON.parse(event.extra.database_failure_attempts);
    assert.deepEqual(attempts.map(({ code, phase, driverReason }) => ({ code, phase, driverReason })),
      [0, 1].map(offset => ({ code: "CONNECTION_TERMINATED", phase: "begin",
        driverReason: reasons[(index + offset) % reasons.length] })));
    const metadata = sentryEventMetadata({ context: event.extra });
    for (const offset of [0, 1]) {
      const reason = reasons[(index + offset) % reasons.length];
      if (reason) assert.ok(metadata.includes(`Database driver reason ${offset + 1}: ${reason}`));
      else assert.ok(!metadata.some(line => line.startsWith(`Database driver reason ${offset + 1}:`)));
    }
    assert.doesNotMatch(JSON.stringify([events, replies, metadata]), /PRIVATE_SENTINEL|postgres:\/\//u);
  }
});

// XMATRIX-HUB-FE: when a quota probe still exceeds the forward clock-skew tolerance,
// retain a bounded skew-seconds scalar in the rejection log without leaking probe data.
test("quota probe future-skew rejection logs bounded futureSkewSec (XMATRIX-HUB-FE)", async (t) => {
  const { ControlError } = await import("@xmatrix/db");
  const { runtimeOperationFailure } = await import("../src/runtime-transport/runtime-operation-failure.ts");
  const logged = [];
  t.mock.method(console, "error", (...args) => { logged.push(args); });
  const rejection = Object.assign(
    new ControlError("machine_command_result_mismatch", 409, "PRIVATE_SENTINEL"),
    { reason: "complete.quota_probe.observation_in_future", commandType: "quota_probe", futureSkewSec: 720 },
  );
  runtimeOperationFailure(rejection);
  assert.equal(logged.length, 1);
  assert.equal(logged[0][1].authorityReason, "complete.quota_probe.observation_in_future");
  assert.equal(logged[0][1].commandType, "quota_probe");
  assert.equal(logged[0][1].futureSkewSec, 720);
  assert.doesNotMatch(JSON.stringify(logged), /PRIVATE_SENTINEL/u);
});

// XMATRIX-HUB-HR: a retryable 503 authority rejection or transient DO restart
// on a staged socket operation (relay.authenticate) must warn at the stage log
// instead of triggering a duplicate CaptureConsole error, while non-retryable
// unexpected authority rejections stay errors.
test("retryable authority rejections and transient DO restarts warn at socket failure stage (XMATRIX-HUB-HR)", async (t) => {
  const { ControlError } = await import("@xmatrix/db");
  const captured = { error: [], warn: [] };
  for (const level of ["error", "warn"]) t.mock.method(console, level, (...args) => captured[level].push(args));

  const replies = [];
  const sockets = new RuntimeSocketState("agent_instance", (_id, message, failure) => ({ message, failure }), () => {});
  const ws = { send: (raw) => replies.push(JSON.parse(raw)) };

  // 1. Retryable 503 ControlError with unpublished code -> runtime.authority_rejected, retryable=true -> warn only.
  await sockets.answerOperation(ws, "connect-1", "Connect failed", async () => {
    throw new ControlError("space_migrating", 503, "Space is migrating", true);
  }, () => "relay.authenticate");
  assert.equal(replies.at(-1).failure.code, "runtime.authority_rejected");
  assert.equal(replies.at(-1).failure.retryable, true);
  assert.equal(captured.error.length, 0, "retryable 503 authority rejection must not log console.error");
  assert.ok(captured.warn.some((args) => args[0] === "xMatrix runtime failure stage" && args[1].stage === "relay.authenticate"));

  // 2. Transient Durable Object reset -> service_restarting, retryable=true -> warn only.
  await sockets.answerOperation(ws, "connect-2", "Connect failed", async () => {
    throw Object.assign(new Error("Durable Object reset because its code was updated."), { retryable: true });
  }, () => "relay.authenticate");
  assert.equal(replies.at(-1).failure.code, "service_restarting");
  assert.equal(replies.at(-1).failure.retryable, true);
  assert.equal(captured.error.length, 0, "transient DO restart must not log console.error");

  // 3. Non-retryable unexpected authority rejection stays console.error.
  await sockets.answerOperation(ws, "connect-3", "Connect failed", async () => {
    throw new ControlError("unexpected_internal_refusal", 500, "Internal failure", false);
  }, () => "relay.authenticate");
  assert.equal(replies.at(-1).failure.code, "runtime.authority_rejected");
  assert.equal(replies.at(-1).failure.retryable, false);
  assert.ok(captured.error.some((args) => args[0] === "xMatrix runtime failure stage"), "non-retryable authority rejection stays error");
});
