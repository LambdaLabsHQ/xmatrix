import assert from "node:assert/strict";
import { test } from "node:test";

import {
  RuntimeSocketState,
  runtimeTransportError,
} from "../src/runtime-transport/ordered-socket-dispatch.ts";
import {
  RuntimeApprovalOperationError,
  RuntimeAuthorityOperationError,
  RuntimeClientOperationError,
  runtimeFailureOrigin,
  runtimeOperationFailure,
  runtimeSessionOriginMetadata,
} from "../src/runtime-transport/runtime-operation-failure.ts";
import { sentryEventMetadata } from "../src/connectors/actions/sentry-event-metadata.ts";
import { PostgresAgentInstancePort } from "../src/runtime-transport/postgres-agent-instance-port.ts";
import { PostgresHumanPort } from "../src/runtime-transport/postgres-human-port.ts";
import { messageCall } from "../src/runtime-transport/runtime-messages.ts";
import { ControlError, MachineControlError, MessageAuthorityError } from "@xmatrix/db";
import { InvalidAuthTokenError } from "../src/auth.ts";
import { capturingConsole } from "./support/capturing-console.mjs";

test("socket errors preserve actionable product messages only through a typed producer", async () => {
  assert.equal(
    runtimeTransportError(new RuntimeClientOperationError("channel_access_changed"), "Request failed"),
    "You no longer have access to this Channel",
  );
});

test("socket errors never expose retired or internal storage architecture", () => {
  for (const message of [
    "Relay Core internal operation failed",
    "Relay authority request failed",
    "Durable Object storage failed",
    "SQLite constraint failed",
    "D1 database unavailable",
  ]) {
    assert.equal(runtimeTransportError(new Error(message), "Request could not be completed"),
      "Request could not be completed");
  }
  assert.equal(runtimeTransportError("unexpected rejection", "Request could not be completed"),
    "Request could not be completed");
});

test("a structured authority error keeps classification and correlation through the socket", async () => {
  const diagnosticId = "diag_11111111-1111-4111-8111-111111111111";
  const error = new RuntimeAuthorityOperationError("get-run", 503, {
    code: "postgres_runtime_unavailable", retryable: true, diagnosticId,
    error: "password=do-not-expose", details: { token: "do-not-expose" },
  });
  const output = [];
  const sockets = new RuntimeSocketState("test", (requestId, message, failure) => ({ requestId, message, failure }), () => {});
  await sockets.answerOperation({ send: value => output.push(JSON.parse(value)) }, "request-1", "Registration failed", async () => { throw error; });
  assert.deepEqual(output, [{ requestId: "request-1", message: "Registration failed", failure: {
    code: "postgres_runtime_unavailable", diagnosticId, retryable: true, stage: "authority.request",
  } }]);
  assert.doesNotMatch(JSON.stringify(output), /password|do-not-expose|token/);
});

test("a Durable Object reset by a deploy reaches a socket as retryable service_restarting", async () => {
  const resetByDeploy = new Error("Durable Object reset because its code was updated.");
  const dropped = Object.assign(new Error("connection to the object failed"), { retryable: true });
  for (const error of [resetByDeploy, dropped]) {
    const output = [];
    const sockets = new RuntimeSocketState("test", (requestId, message, failure) => ({ requestId, message, failure }), () => {});
    const logged = await capturingConsole(() => sockets.answerOperation(
      { send: (value) => output.push(JSON.parse(value)) }, "request-1", "Registration failed", async () => { throw error; }));
    assert.equal(output.length, 1);
    assert.equal(output[0].message, "Registration failed");
    assert.equal(output[0].failure.code, "service_restarting");
    assert.equal(output[0].failure.retryable, true);
    assert.equal(output[0].failure.stage, "runtime.session");
    assert.match(output[0].failure.diagnosticId, /^diag_[a-f0-9-]{36}$/);
    // A deploy is expected, not a Hub fault, and its text never crosses the socket.
    assert.equal(logged.error.length, 0);
    assert.doesNotMatch(JSON.stringify(output), /Durable Object|connection to the object/);
  }
  // Anything else unclassified stays a non-retryable session failure.
  const output = [];
  const sockets = new RuntimeSocketState("test", (requestId, message, failure) => ({ requestId, message, failure }), () => {});
  await capturingConsole(() => sockets.answerOperation(
    { send: (value) => output.push(JSON.parse(value)) }, "request-2", "Registration failed",
    async () => { throw new Error("Durable Object storage failed"); }));
  assert.equal(output[0].failure.code, "runtime.session_failed");
  assert.equal(output[0].failure.retryable, false);
});

/** The one frame a socket sends, and what the Hub logs, when `error` fails an operation. */
async function answered(error) {
  const output = [];
  const sockets = new RuntimeSocketState("test", (requestId, message, failure) => ({ requestId, message, failure }), () => {});
  const operation = typeof error === "function" ? error : async () => { throw error; };
  const logged = await capturingConsole(() => sockets.answerOperation(
    { send: (value) => output.push(JSON.parse(value)) }, "request-1", "Request failed", operation));
  assert.equal(output.length, 1);
  return { frame: output[0], logged };
}

test("a lost transaction conflict reaches a socket under its own retryable code", async () => {
  const { frame, logged } = await answered(Object.assign(new Error("deadlock detected"), { code: "40P01" }));
  assert.deepEqual([frame.failure.code, frame.failure.retryable, frame.failure.stage],
    ["transaction_conflict", true, "authority.request"]);
  assert.equal(logged.error.length, 0, "the original exception owns the Sentry report");
  assert.deepEqual(logged.warn.filter(([message]) => message === "xMatrix runtime authority rejection")
    .map(([message, detail]) => [message, detail.authorityCode]),
    [["xMatrix runtime authority rejection", "transaction_conflict"]]);
  assert.doesNotMatch(JSON.stringify(frame), /deadlock/);
});

test("a message call's database outage is reported once and the socket only warns (XMATRIX-HUB-CH)", async () => {
  // The acknowledge-message call classifies the outage itself before the socket sees it.
  let rejection;
  const classified = await capturingConsole(async () => {
    rejection = await messageCall("acknowledge-message", async () => {
      throw new Error("Connection terminated unexpectedly");
    }).catch(error => error);
  });
  assert.ok(rejection instanceof RuntimeAuthorityOperationError);
  assert.equal(classified.error.length, 0);
  const reported = classified.warn.find(([message]) => message === "xMatrix server operation failed")?.[1];
  assert.equal(reported?.event, "postgres.message-authority", "the classification owns the one report");
  const { frame, logged } = await answered(rejection);
  assert.equal(frame.failure.retryable, true);
  assert.equal(frame.failure.diagnosticId, reported.diagnosticId, "the client gets the reported id");
  assert.equal(logged.error.length, 0, "no second, error-level capture of the same outage");
  assert.deepEqual(classified.warn.concat(logged.warn).filter(([message]) => message === "xMatrix runtime authority rejection")
    .map(([, detail]) => [detail.authorityCode, detail.status]), [["postgres_message_authority_unavailable", 503]]);
  // A decided message rejection was never reported, so the socket still owns its log.
  const refused = await messageCall("append-message", async () => {
    throw new MessageAuthorityError("message_exists", 409, "refused");
  }).catch(error => error);
  assert.equal(refused.reported, false);
});

test("a repository rejection on a socket is reported once, under the id its client is given", async () => {
  const { frame, logged } = await answered(new ControlError("forbidden", 403, "principal cannot manage this Space"));
  assert.deepEqual(logged.error.map(([message, detail]) => [message, detail.diagnosticId]),
    [["xMatrix runtime authority rejection", frame.failure.diagnosticId]]);
});

test("XMATRIX-HUB-7S: a launch transition conflict logs the bounded states", async () => {
  const conflict = Object.assign(new ControlError("launch_transition_conflict", 409,
    "Invalid Agent Launch transition connected -> prepared"), { reason: "connected_to_prepared" });
  const { frame, logged } = await answered(conflict);
  assert.equal(frame.failure.code, "runtime.authority_rejected");
  assert.equal(frame.failure.retryable, false);
  const [[, detail]] = logged.error.filter(([message]) => message === "xMatrix runtime authority rejection");
  assert.equal(detail.authorityReason, "connected_to_prepared");
  assert.equal(detail.authorityCode, "launch_transition_conflict");
  assert.equal(detail.status, 409);
  assert.doesNotMatch(JSON.stringify(detail), /Invalid|->/);
  assert.doesNotMatch(JSON.stringify(frame), /connected_to_prepared/);
});

test("XMATRIX-HUB-FE: terminal launch transition conflicts warn instead of logging an error", async () => {
  for (const reason of ["cancelled_to_failed", "cancelled_to_admitted", "cancelled_to_spawned", "cancelled_to_connected", "connected_to_failed"]) {
    const conflict = Object.assign(new ControlError("launch_transition_conflict", 409,
      `Invalid Agent Launch transition ${reason}`), { reason });
    const { frame, logged } = await answered(conflict);
    assert.equal(frame.failure.code, "runtime.authority_rejected");
    assert.equal(frame.failure.retryable, false);
    assert.equal(logged.error.length, 0, `${reason} is a terminal lifecycle fence, not a Hub error`);
    const [[, detail]] = logged.warn.filter(([message]) => message === "xMatrix runtime authority rejection");
    assert.equal(detail.authorityCode, "launch_transition_conflict");
    assert.equal(detail.authorityReason, reason);
    assert.equal(detail.status, 409);
  }
});

test("XMATRIX-HUB-7F: a stale lease logs which fence refused it and on what command type", async () => {
  const stale = Object.assign(new ControlError("machine_command_stale_lease", 409, "Machine command lease is stale"),
    { reason: "complete.owner", commandType: "harness_action" });
  const { frame, logged } = await answered(stale);
  assert.equal(frame.failure.code, "machine_command_stale_lease");
  assert.equal(frame.failure.retryable, false);
  assert.equal(logged.error.length, 0, "a lease fence that held is not a Hub error");
  const [[, detail]] = logged.warn.filter(([message]) => message === "xMatrix runtime authority rejection");
  assert.deepEqual([detail.authorityReason, detail.commandType], ["complete.owner", "harness_action"]);
  assert.doesNotMatch(JSON.stringify(frame), /complete\.owner|harness_action/, "the labels stay in the Hub's log");
  const unlabelled = await answered(Object.assign(new ControlError("machine_command_stale_lease", 409, "stale"),
    { reason: "Private Reason", commandType: { nested: true } }));
  assert.equal(unlabelled.logged.error.length, 0);
  const [[, plain]] = unlabelled.logged.warn;
  assert.equal(plain.authorityReason, undefined);
  assert.equal(plain.commandType, undefined);
});

test("XMATRIX-HUB-7S: a result mismatch logs which check refused it and on what command type", async () => {
  const mismatch = Object.assign(new ControlError("machine_command_result_mismatch", 409,
    "Quota result differs from the issued probe"), { reason: "complete.quota_probe", commandType: "quota_probe" });
  const { frame, logged } = await answered(mismatch);
  assert.equal(frame.failure.code, "runtime.authority_rejected");
  const [[, detail]] = logged.error.filter(([message]) => message === "xMatrix runtime authority rejection");
  assert.deepEqual([detail.authorityCode, detail.authorityReason, detail.commandType],
    ["machine_command_result_mismatch", "complete.quota_probe", "quota_probe"]);
  assert.doesNotMatch(JSON.stringify(frame), /complete\.quota_probe/, "the labels stay in the Hub's log");
});

test("HUB-7F lease timing is logged once, bounded and absent from the socket reply", async () => {
  const leaseTiming = { leaseWindowMs: 10_000, leaseExpiredForMs: 2_000, commandAgeMs: 120_000 };
  const { frame, logged } = await answered(Object.assign(new ControlError("machine_command_stale_lease", 409, "stale"),
    { reason: "renew.expired", commandType: "harness_action", leaseTiming }));
  assert.equal(logged.error.length, 0, "a lease fence that held is not a Hub error");
  assert.equal(logged.warn.length, 1);
  assert.deepEqual(logged.warn[0][1], { ...frame.failure, authorityCode: "machine_command_stale_lease",
    operation: "Error", status: 409, authorityReason: "renew.expired", commandType: "harness_action", ...leaseTiming });
  assert.doesNotMatch(JSON.stringify(frame), /leaseWindow|leaseExpired|commandAge/);
  for (const [unsafe, expected] of [["private", {}], [null, {}],
    [{ ...leaseTiming, leaseWindowMs: "10000", secret: "private" }, { leaseExpiredForMs: 2_000, commandAgeMs: 120_000 }],
    [{ leaseWindowMs: -1, leaseExpiredForMs: Infinity, commandAgeMs: NaN }, {}],
    [{ leaseWindowMs: 60_001, leaseExpiredForMs: 86_400_001, commandAgeMs: 1.5 }, {}]]) {
    const { logged: rejected } = await answered(Object.assign(new ControlError("machine_command_stale_lease", 409, "stale"),
      { leaseTiming: unsafe }));
    assert.equal(rejected.error.length, 0);
    const detail = rejected.warn[0][1];
    assert.equal(detail.leaseWindowMs, expected.leaseWindowMs);
    assert.equal(detail.leaseExpiredForMs, expected.leaseExpiredForMs);
    assert.equal(detail.commandAgeMs, expected.commandAgeMs);
    assert.doesNotMatch(JSON.stringify(rejected.warn), /private|secret/);
  }
});

test("a permanent authority rejection never becomes automatically retryable", async () => {
  const failure = new RuntimeAuthorityOperationError("append-message", 403, {
    code: "agent_run_forbidden", retryable: true, diagnosticId: "Bearer private-token",
  }).failure;
  assert.equal(failure.retryable, false);
  assert.match(failure.diagnosticId, /^diag_[a-f0-9-]{36}$/);
});


test("unclassified exception text and duck-typed public fields never cross the socket", async () => {
  const outputs = [];
  const sockets = new RuntimeSocketState("test", (requestId, message, failure) => ({ requestId, message, failure }), () => {});
  for (const error of [new Error("password=PRIVATE_SENTINEL"), new Error("C:\\private\\token.txt"),
    { message: "PRIVATE_SENTINEL", publicMessage: "PRIVATE_SENTINEL", failure: { code: "forbidden" } }]) {
    assert.equal(runtimeTransportError(error, "Request failed"), "Request failed");
    await sockets.answerOperation({ send: raw => outputs.push(JSON.parse(raw)) }, "request", "Request failed",
      async () => { throw error; }, () => "relay.bind_delivery");
  }
  assert.doesNotMatch(JSON.stringify(outputs), /PRIVATE_SENTINEL|private|password/);
  assert.ok(outputs.every(output => output.failure.stage === "relay.bind_delivery" && output.failure.originStage === "runtime.session"));
});

test("a missing run keeps its own code so the Machine Daemon can stop reporting it", async () => {
  // The daemon drops a run it can never report again, and it decides that from
  // the code. Rewriting this one to the generic rejection is what made it
  // re-send the same exit forever.
  const missing = new RuntimeAuthorityOperationError("machine-run-exited", 404, {
    code: "run_not_found", error: "Machine Daemon report run is not owned by this principal",
  });
  assert.equal(missing.failure.code, "run_not_found");
  assert.equal(missing.failure.retryable, false);

  // A code outside the public set is still withheld: this widens the allowlist
  // by exactly one entry, it does not open the classifier to authority detail.
  const internal = new RuntimeAuthorityOperationError("machine-run-exited", 404, {
    code: "postgres_relation_missing", error: "relation data.runs does not exist",
  });
  assert.equal(internal.failure.code, "runtime.authority_rejected");
});

test("a missing approval secret keeps actionable classification without private catalog details", async () => {
  const error = new RuntimeApprovalOperationError("secret-and-request-broker", 404,
    { code: "secret_not_found", error: "Secret 'PRIVATE_ALIAS' not found", retryable: false });
  assert.equal(error.failure.code, "secret_not_found");
  assert.equal(error.failure.retryable, false);
  const message = runtimeTransportError(error, "Request failed");
  assert.match(message, /required secret has not been saved/);
  assert.doesNotMatch(message, /PRIVATE_ALIAS|runtime.authority_rejected/);
});

test("a secret the registration no longer allows names its fix instead of a generic rejection", () => {
  const error = new RuntimeApprovalOperationError("machine-daemon-control", 403, {
    code: "secret_not_admitted", error: "A requested secret is not configured for this Agent's registration",
    retryable: false,
  });
  assert.equal(error.failure.code, "secret_not_admitted");
  assert.match(error.publicMessage, /no longer allows a requested secret/);
  assert.match(error.publicMessage, /code=secret_not_admitted/);
  assert.doesNotMatch(error.publicMessage, /runtime\.authority_rejected/);
});

test("an unclassified failure logs where it was thrown and its shape, never what it said (XMATRIX-HUB-AX)", async () => {
  function authenticationBinding() { throw new TypeError("token for user-secret@example.test expired"); }
  let error;
  try { authenticationBinding(); } catch (caught) { error = caught; }
  const origin = runtimeFailureOrigin(error);
  assert.equal(origin.errorClass, "TypeError");
  assert.equal(origin.origin.split(",")[0], "authenticationBinding");
  assert.equal(origin.errorShape, "unlisted_17_80");
  assert.doesNotMatch(JSON.stringify(origin), /user-secret|expired/u);
  assert.deepEqual(runtimeFailureOrigin("plain text"), { errorClass: "string", origin: "", errorShape: "empty" });
  assert.equal(runtimeFailureOrigin(new TypeError("")).errorShape, "empty");
  assert.equal(runtimeFailureOrigin(new TypeError("Can't call WebSocket send() after close()")).errorShape,
    "websocket_send_after_close");
  const circular = new TypeError("Converting circular structure to JSON\n    --> starting at object with constructor 'Secret'");
  assert.equal(runtimeFailureOrigin(circular).errorShape, "json_circular");
  assert.doesNotMatch(JSON.stringify(runtimeFailureOrigin(circular)), /Secret/u);
  const logged = await capturingConsole(() => { runtimeOperationFailure(error); });
  const payload = logged.error[0][1];
  assert.equal(payload.errorShape, "unlisted_17_80");
  assert.equal(payload.errorClass, "TypeError");
  assert.doesNotMatch(JSON.stringify(logged), /user-secret|example\.test/u);
  const context = { ...payload, errorShape: "user-secret@example.test", origin: "leak user-secret", errorClass: "leak user-secret" };
  assert.deepEqual(runtimeSessionOriginMetadata(context), []);
  assert.deepEqual(sentryEventMetadata({ context: payload }), [
    `Runtime error class: TypeError`,
    `Runtime error origin: ${payload.origin}`,
    "Runtime error shape: unlisted_17_80",
    `Diagnostic reference: ${payload.diagnosticId}`,
  ]);
  assert.deepEqual(sentryEventMetadata({ context }), [`Diagnostic reference: ${payload.diagnosticId}`]);
});

function credentialPort(authenticate) {
  return new PostgresAgentInstancePort({
    authenticate,
    runtime: { async getRun() { throw new Error("unexpected Run read"); }, async transition() { return {}; } },
    history: { async join() {}, async leave() {}, async replay() {}, async history() {} },
    signals: { async publish() {} },
  });
}

/** The connect path: authenticate inside answerOperation with the failing stage. */
async function connectWith(port) {
  const output = [];
  const sockets = new RuntimeSocketState("test", (requestId, message, failure) => ({ requestId, message, failure }), () => {});
  const logged = await capturingConsole(() => sockets.answerOperation(
    { send: (raw) => output.push(JSON.parse(raw)) }, "connect-1", "Agent session request could not be completed",
    () => port.authenticate({ type: "agent_instance_connect", token: "stale", identityId: "agent", name: "Agent" }),
    () => "relay.authenticate"));
  return { logged, output };
}

test("an expired Agent run credential is answered by code and never reported as a Hub error (XMATRIX-HUB-65)", async () => {
  const { logged, output } = await connectWith(credentialPort(async () => { throw new InvalidAuthTokenError(); }));
  assert.deepEqual(logged.error, []);
  assert.deepEqual(logged.warn.map(([message]) => message),
    ["xMatrix runtime product rejection", "xMatrix runtime failure stage"]);
  assert.equal(output.length, 1);
  assert.equal(output[0].message, "The Agent run credential is invalid or expired. Reconnect with a fresh credential.");
  assert.equal(output[0].failure.code, "agent_run_credential_invalid");
  assert.equal(output[0].failure.retryable, false);
  assert.equal(output[0].failure.stage, "relay.authenticate");
});

test("a credential check that fails for another reason stays a reported session failure", async () => {
  const { logged, output } = await connectWith(credentialPort(async () => { throw new Error("signing key read failed"); }));
  assert.deepEqual(logged.error.map(([message]) => message),
    ["xMatrix runtime session failure", "xMatrix runtime failure stage"]);
  assert.deepEqual(logged.warn, []);
  assert.equal(output[0].failure.code, "runtime.session_failed");
  assert.equal(output[0].message, "Agent session request could not be completed");
});

test("XMATRIX-HUB-8R: focusing a Channel that is gone answers channel_not_found without a Hub error", async () => {
  const port = new PostgresHumanPort({
    authenticate: async () => { throw new Error("unused"); },
    readHistory: () => messageCall("channel-history", async () => {
      throw new MessageAuthorityError("channel_not_found", 404, "Channel not found");
    }),
  });
  const { frame, logged } = await answered(
    () => port.focusChannel({ user: { id: "user-1" } }, { channelId: "deleted-channel", historyLimit: 30 }));
  assert.deepEqual([frame.failure.code, frame.failure.retryable], ["channel_not_found", false]);
  assert.equal(logged.error.length, 0, "a deleted Channel is the caller's fact, not a Hub error");
  assert.deepEqual(logged.warn.map(([message, detail]) => [message, detail.authorityCode, detail.operation, detail.status]),
    [["xMatrix runtime authority rejection", "channel_not_found", "channel-history", 404]]);
});

test("XMATRIX-HUB-CH: acknowledge ahead of committed sequence warns without a Hub error", async () => {
  const { frame, logged } = await answered(() => messageCall("acknowledge-message", async () => {
    throw new MessageAuthorityError("ack_ahead_of_commit", 409, "Cursor cannot exceed committed sequence");
  }));
  assert.deepEqual([frame.failure.code, frame.failure.retryable], ["runtime.authority_rejected", false]);
  assert.equal(logged.error.length, 0, "a cursor past commit is the caller's fact, not a Hub error");
  assert.deepEqual(logged.warn.map(([message, detail]) => [message, detail.authorityCode, detail.operation, detail.status]),
    [["xMatrix runtime authority rejection", "ack_ahead_of_commit", "acknowledge-message", 409]]);
});

test("XMATRIX-HUB-FE: retryable Agent Launch handover unavailability warns without a Hub error", async () => {
  const { frame, logged } = await answered(new ControlError("agent_launch_handover_unavailable", 503,
    "Agent Launch Channel coordinator is unavailable", true));
  assert.deepEqual([frame.failure.code, frame.failure.retryable], ["runtime.authority_rejected", true]);
  assert.equal(logged.error.length, 0, "a retryable handover 503 is for the caller to replay, not a Hub error");
  assert.deepEqual(logged.warn.map(([message, detail]) => [message, detail.authorityCode, detail.operation, detail.status]),
    [["xMatrix runtime authority rejection", "agent_launch_handover_unavailable", "Error", 503]]);
});

test("XMATRIX-HUB-FE: reused Machine command id (idempotency_mismatch) warns without a Hub error", async () => {
  const { frame, logged } = await answered(
    new MachineControlError("idempotency_mismatch", 409, "Machine command id was reused"));
  assert.deepEqual([frame.failure.code, frame.failure.retryable], ["runtime.authority_rejected", false]);
  assert.equal(logged.error.length, 0, "a reused Machine command id is the caller's fence, not a Hub error");
  assert.deepEqual(logged.warn.map(([message, detail]) => [message, detail.authorityCode, detail.operation, detail.status]),
    [["xMatrix runtime authority rejection", "idempotency_mismatch", "MachineControlError", 409]]);
});

test("XMATRIX-HUB-AA: terminal Run or Instance reconnect rejections are ordinary client refusals", async () => {
  for (const code of ["agent_run_not_live", "agent_instance_not_live"]) {
    const { frame, logged } = await answered(() => { throw new RuntimeClientOperationError(code); });
    assert.deepEqual([frame.failure.code, frame.failure.retryable], [code, false]);
    assert.equal(logged.error.length, 0, "a reconnect after a Run or Instance ended is not a Hub fault");
    assert.deepEqual(logged.warn.map(([message]) => message), ["xMatrix runtime product rejection"]);
  }
});

test("XMATRIX-HUB-7P: stale Agent live delivery binding is an ordinary client refusal", async () => {
  const { frame, logged } = await answered(() => { throw new RuntimeClientOperationError("agent_delivery_binding_stale"); });
  assert.deepEqual([frame.failure.code, frame.failure.retryable], ["agent_delivery_binding_stale", false]);
  assert.equal(logged.error.length, 0, "a replaced or closed live binding is not a Hub session failure");
  assert.deepEqual(logged.warn.map(([message]) => message), ["xMatrix runtime product rejection"]);
});

test("XMATRIX-HUB-F0: ended Agent Run append rejections warn with their fence reason; mismatches stay errors", async () => {
  const cases = [
    ...["run_not_live", "instance_deleted", "instance_handed_off", "execution_cancelled"].map(reason => [reason, "warn"]),
    ...["principal_mismatch", "execution_key_mismatch", undefined].map(reason => [reason, "error"]),
  ];
  for (const [reason, level] of cases) {
    const { frame, logged } = await answered(() => messageCall("append-message", async () => {
      throw new MessageAuthorityError("agent_run_forbidden", 403, "Message requires its exact active Agent Run", false, reason);
    }));
    assert.deepEqual([frame.failure.code, frame.failure.retryable], ["agent_run_forbidden", false]);
    const other = level === "warn" ? "error" : "warn";
    assert.equal(logged[other].length, 0, `${reason ?? "unlabeled"} must log at ${level}`);
    assert.deepEqual(logged[level].map(([message, detail]) => [message, detail.authorityCode, detail.authorityReason, detail.operation, detail.status]),
      [["xMatrix runtime authority rejection", "agent_run_forbidden", reason, "append-message", 403]]);
    if (reason) assert.doesNotMatch(JSON.stringify(frame), new RegExp(reason), "internal fence reason stays out of socket frames");
  }
});
