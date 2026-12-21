import { ControlError } from "@xmatrix/db";
import { reportMachineDaemonCredentialFailure } from "../connections/machine-daemon/credential-failure";
import { reportPostgresConflict } from "../postgres-conflict-diagnostic";

import { transientDurableObjectFailure } from "../durable-object-failure";
import { postgresTransactionConflict, retryablePostgresFailure, TRANSACTION_CONFLICT } from "../postgres-error-classification";
import { safeServerDiagnosticId } from "../server-error-diagnostic";
import { reportRuntimeDatabaseFailure } from "./runtime-database-failure";
import { reportMachineRegistryCausalityFailure } from "./machine-registry-causality";
import { reportAgentBindingFailure, type AgentBindingFailure } from "./agent-binding-failure";

import type { RuntimeOperationFailure } from "@xmatrix/protocol";
export type { RuntimeOperationFailure } from "@xmatrix/protocol";
// `run_not_found` is as safe to publish as the `not_found` beside it — "that
// run is gone, or was never yours" carries no authority detail — and the
// Machine Daemon needs it by name: with the code rewritten to the generic
// `runtime.authority_rejected`, the daemon cannot tell a dead run from a
// transient failure and re-sends its exit report forever.
const PUBLIC_CODES = new Set([
  "conflict", "forbidden", "not_found", "channel_not_found", "run_not_found", "agent_run_forbidden",
  "invalid_runtime_request", "postgres_runtime_unavailable", "postgres_runtime_internal_error",
  "runtime_transaction_retry_exhausted", "runtime_sql_contract_error", TRANSACTION_CONFLICT.code,
  "request_expired", "request_not_found", "request_already_decided", "request_machine_mismatch", "secret_not_found",
  "secret_not_admitted",
  "invalid_remember_policy", "persistent_secret_approval_forbidden", "unsafe_request_prefix",
  "request_context_unavailable", "request_context_mismatch", "machine_offline",
  "machine_command_stale_lease", "machine_command_lease_required", "machine_command_not_leased",
  "machine_daemon_stale_epoch",
]);
// The authority already holds a fact under this command or message id. The
// caller learns its id is taken; the Hub has not failed. Machine / lifecycle
// control names the same fence `idempotency_mismatch` (XMATRIX-HUB-FE).
const COMMITTED_IDENTITY_CONFLICT_CODES = new Set([
  "idempotency_conflict", "idempotency_mismatch", "message_exists",
]);
// A frame that was still in flight on a Machine Daemon connection when the same
// daemon connected again. Only a connect advances the epoch, so the authority's
// fence did its job; the Hub has not failed.
const SUPERSEDED_CONNECTION_CODE = "machine_daemon_stale_epoch";
// The caller no longer holds the command lease (`complete.owner`, `renew.status`,
// and the other static reasons). The 409 is that fence; the Hub has not failed.
const STALE_COMMAND_LEASE_CODE = "machine_command_stale_lease";
// The caller named something that is gone: a Channel deleted (or never
// readable) before a Human focused it (XMATRIX-HUB-8R), a reply target
// recalled before a notice answered it, which the notice then says at the top
// level (XMATRIX-HUB-D4), or a position anchor unavailable in this Channel,
// which work activity then appends at the tail (XMATRIX-HUB-FF). The client is
// answered with the code; the Hub has not failed.
const ORDINARY_GONE_CODES = new Set(["channel_not_found", "invalid_reply_target", "invalid_position_target"]);
// The caller advanced a delivery cursor past the Channel's committed sequence
// (XMATRIX-HUB-CH). The 409 is that fence; the Hub has not failed.
const ACK_AHEAD_OF_COMMIT_CODE = "ack_ahead_of_commit";
// An Agent Run that already ended (stopped, deleted, handed off, or cancelled)
// cannot commit an in-flight socket write. The 403 is that lifecycle fence,
// not a Hub fault (XMATRIX-HUB-F0); unexpected proof or scope mismatches keep
// logging at error with their static reason.
const ENDED_AGENT_RUN_REASONS = new Set([
  "run_not_live", "instance_deleted", "instance_handed_off", "execution_cancelled",
]);
// A launch that already reached a terminal state cannot accept late daemon
// lifecycle reports (`cancelled_to_failed`, etc.). The 409 is that lifecycle
// fence, not a Hub fault (XMATRIX-HUB-FE); unexpected transitions (such as
// `connected_to_prepared`) still log at error.
const TERMINAL_LAUNCH_CONFLICT_REASONS = new Set([
  "cancelled_to_admitted", "cancelled_to_spawned", "cancelled_to_connected", "cancelled_to_failed",
  "connected_to_failed",
]);
const AUTHORITY_CODE = /^[a-z][a-z0-9_.]{0,79}$/u;
/** A release the connect handshake named (`4.16.1`, `4.16.1-beta.66`). Same shape as a diagnostic version. */
const CLIENT_RELEASE_VERSION = /^\d{1,6}(\.\d{1,6}){0,3}(-[0-9A-Za-z.]{1,32})?$/u;

/** Keeps safe classification across an authority rejection without copying its body. */
export class RuntimeAuthorityOperationError extends Error {
  readonly failure: RuntimeOperationFailure;
  /** A 409 saying the command or message id is already committed. */
  readonly committedIdentityConflict: boolean;
  /** The HTTP status the authority answered, for the caller's own bounded decision. */
  readonly status: number;
  /** The authority's bounded rejection code, even when it is not public. */
  readonly authorityCode: string;
  /** Whether the authority constructor already logged this rejection at warn level (retryable/expected fence). */
  readonly warnOnly: boolean;
  /** `reported`: the original failure already owns its Sentry event, with its evidence. */
  constructor(operation: string, status: number, body: unknown, readonly reported = false) {
    super(`PostgreSQL rejected ${operation} (${status})`);
    const value = body && typeof body === "object" ? body as Record<string, unknown> : {};
    const code = typeof value.code === "string" && PUBLIC_CODES.has(value.code)
      ? value.code : "runtime.authority_rejected";
    this.failure = { code, diagnosticId: safeServerDiagnosticId(value.diagnosticId) ?? `diag_${crypto.randomUUID()}`,
      retryable: value.retryable === true && (status === 503 || status === 429),
      stage: "authority.request" };
    this.committedIdentityConflict = status === 409 && typeof value.code === "string" &&
      COMMITTED_IDENTITY_CONFLICT_CODES.has(value.code);
    // The originating authority owns its private details. Correlation here is
    // intentionally free of response bodies, SQL, credentials and payloads.
    // The log keeps the authority's own code: the client's copy folds every
    // unpublished code into `runtime.authority_rejected`, which names no cause.
    const authorityCode = typeof value.code === "string" && AUTHORITY_CODE.test(value.code)
      ? value.code : "unknown";
    this.status = status;
    this.authorityCode = authorityCode;
    // Which fence refused, and on what command type (static labels, e.g. a stale lease's).
    const label = (field: unknown) => typeof field === "string" && AUTHORITY_CODE.test(field) ? field : undefined;
    const authorityReason = label(value.reason), commandType = label(value.commandType);
    // A retryable 503/429 (coordinator handover, catalog timeout, conflict) is
    // the answer that tells the caller to replay; CaptureConsole must not open
    // a Hub issue for it (XMATRIX-HUB-FE / HUB-8V).
    this.warnOnly = reported || this.committedIdentityConflict || this.failure.retryable ||
      code === SUPERSEDED_CONNECTION_CODE ||
      code === STALE_COMMAND_LEASE_CODE || code === TRANSACTION_CONFLICT.code ||
      ORDINARY_GONE_CODES.has(authorityCode) || authorityCode === ACK_AHEAD_OF_COMMIT_CODE ||
      (authorityCode === "agent_run_forbidden" && authorityReason !== undefined &&
        ENDED_AGENT_RUN_REASONS.has(authorityReason)) ||
      (authorityCode === "launch_transition_conflict" && authorityReason !== undefined &&
        TERMINAL_LAUNCH_CONFLICT_REASONS.has(authorityReason));
    (this.warnOnly ? console.warn : console.error)(
      "xMatrix runtime authority rejection", { ...this.failure, authorityCode, operation, status,
        ...(authorityReason ? { authorityReason } : {}), ...(commandType ? { commandType } : {}),
        ...leaseTimingDiagnostic(value), ...quotaSkewDiagnostic(value) });
  }
}

/** Fixed durations only; never copy an authority's arbitrary diagnostic object. */
function leaseTimingDiagnostic(value: Record<string, unknown>): Record<string, number> {
  if (value.code !== "machine_command_stale_lease" || !value.leaseTiming || typeof value.leaseTiming !== "object") return {};
  const timing = value.leaseTiming as Record<string, unknown>;
  return Object.fromEntries(["leaseWindowMs", "leaseExpiredForMs", "commandAgeMs"].flatMap(key => {
    const ms = timing[key], max = key === "leaseWindowMs" ? 60_000 : 86_400_000;
    return typeof ms === "number" && Number.isInteger(ms) && ms >= 0 && ms <= max ? [[key, ms]] : [];
  }));
}

/** Bounded forward clock skew in seconds (capped at 7d) when a quota probe still exceeds tolerance. */
function quotaSkewDiagnostic(value: Record<string, unknown>): Record<string, number> {
  if (value.code !== "machine_command_result_mismatch") return {};
  const sec = value.futureSkewSec;
  return typeof sec === "number" && Number.isInteger(sec) && sec >= 0 && sec <= 604_800
    ? { futureSkewSec: sec } : {};
}

/**
 * A repository rejection, lost conflict or database outage met on a socket,
 * classified as the authority rejection it is: its own code when that is
 * public, retryable only for a conflict or an outage.
 */
function authorityOperationError(error: unknown): RuntimeAuthorityOperationError | undefined {
  if (error instanceof RuntimeAuthorityOperationError) return error;
  if (!error || typeof error !== "object") return undefined;
  const known = rejections.get(error);
  if (known) return known;
  const rejection = authorityRejection(error);
  if (rejection) rejections.set(error, rejection);
  return rejection;
}

// A thrown error is one rejection: its failure and its copy are read
// separately, and a second one would log it again under another diagnostic id.
const rejections = new WeakMap<object, RuntimeAuthorityOperationError>();

function authorityRejection(error: object): RuntimeAuthorityOperationError | undefined {
  if (error instanceof ControlError) {
    const { reason, commandType, leaseTiming, futureSkewSec } = error as ControlError & {
      reason?: unknown; commandType?: unknown; leaseTiming?: unknown; futureSkewSec?: unknown };
    const body = { code: error.code, retryable: error.retryable, reason, commandType, leaseTiming, futureSkewSec };
    return Object.hasOwn(APPROVAL_MESSAGES, error.code)
      ? new RuntimeApprovalOperationError(error.name, error.status, body)
      : new RuntimeAuthorityOperationError(error.name, error.status, body);
  }
  if (postgresTransactionConflict(error)) {
    reportPostgresConflict(error);
    return new RuntimeAuthorityOperationError("postgres", 503, { code: TRANSACTION_CONFLICT.code, retryable: true }, true);
  }
  if (retryablePostgresFailure(error)) {
    // An outage met on a socket (XMATRIX-HUB-7J/8Y) is reported once, as the
    // database failure with its attempts' evidence, under the id the client gets.
    const diagnosticId = `diag_${crypto.randomUUID()}`;
    return new RuntimeAuthorityOperationError("postgres", 503, { code: "postgres_runtime_unavailable", retryable: true,
      diagnosticId }, reportRuntimeDatabaseFailure(error, diagnosticId));
  }
  return undefined;
}

/** Whether a socket failure's original already owns its report, so a stage log only warns. */
export function runtimeFailureReported(error: unknown): boolean {
  return error instanceof RuntimeClientOperationError || authorityOperationError(error)?.reported === true;
}

/**
 * Whether a socket failure stage log should stay at warn level rather than
 * opening a duplicate CaptureConsole error (XMATRIX-HUB-HR): retryable 503/429
 * authority rejections, expected lifecycle fences, transient DO restarts, and
 * errors already reported with structured evidence.
 */
export function runtimeFailureStageWarnOnly(error: unknown): boolean {
  return runtimeFailureReported(error) || authorityOperationError(error)?.warnOnly === true ||
    transientDurableObjectFailure(error);
}

/** The authority fenced this frame because a newer connect replaced its connection. */
export function supersededMachineDaemonConnection(error: unknown): boolean {
  return authorityOperationError(error)?.failure.code === SUPERSEDED_CONNECTION_CODE;
}

export function runtimeOperationFailure(error: unknown): RuntimeOperationFailure {
  if (error instanceof RuntimeClientOperationError) return error.failure;
  const rejected = authorityOperationError(error);
  if (rejected) return rejected.failure;
  // A Durable Object the Hub was redeploying, lost or overloaded: the same
  // retryable `service_restarting` the HTTP routes answer, so a client redials
  // instead of treating a deploy as its own failure.
  if (transientDurableObjectFailure(error)) {
    const failure = { code: "service_restarting", diagnosticId: `diag_${crypto.randomUUID()}`,
      retryable: true, stage: "runtime.session" };
    console.warn("xMatrix runtime session met a restarting Durable Object", { ...failure, ...runtimeFailureOrigin(error) });
    return failure;
  }
  const failure = { code: "runtime.session_failed", diagnosticId: `diag_${crypto.randomUUID()}`,
    retryable: false, stage: "runtime.session" };
  // Where it was thrown, never what it said: an unclassified error's message
  // may carry request data, so the log keeps its class, call sites and a fixed
  // shape token (XMATRIX-HUB-AX). Typed credential and database reports own
  // their event and fixed diagnosis. A second console capture would discard
  // those fields and duplicate it.
  const reported = reportMachineDaemonCredentialFailure(error, failure.diagnosticId) ||
    reportMachineRegistryCausalityFailure(error, failure.diagnosticId) ||
    reportRuntimeDatabaseFailure(error, failure.diagnosticId);
  (reported ? console.warn : console.error)("xMatrix runtime session failure", { ...failure, ...runtimeFailureOrigin(error) });
  return failure;
}

/**
 * The error's class, its innermost function names, and a fixed shape token.
 * Keep names in a scalar: Sentry normalizes nested console arguments before
 * building the title, replacing an array here with the literal `[Array]`.
 * The shape never copies the message: a platform sentence maps to one token,
 * anything else is only how long that sentence was.
 */
export function runtimeFailureOrigin(error: unknown): { errorClass: string; origin: string; errorShape: string } {
  const errorClass = error instanceof Error && /^[A-Za-z_$][\w$]{0,79}$/u.test(error.constructor.name)
    ? error.constructor.name : typeof error;
  const stack = error instanceof Error && typeof error.stack === "string" ? error.stack : "";
  const origin = stack.split("\n").slice(1)
    .map((line) => /^\s*at (?:async )?([A-Za-z_$][\w$.<>]{0,119}) \(/u.exec(line)?.[1])
    .filter((name): name is string => name !== undefined)
    .slice(0, 4).join(",");
  return { errorClass, origin, errorShape: boundedRuntimeErrorShape(error) };
}

/** Exact platform sentences. The circular-JSON prefix is the one exception: V8 appends a constructor path, and the token stops before that tail. */
const RUNTIME_ERROR_SHAPES: ReadonlyMap<string, string> = new Map([
  ["Can't call WebSocket send() after close()", "websocket_send_after_close"],
  ["Can't call WebSocket send() after close().", "websocket_send_after_close"],
  ["Can't call WebSocket send() after close.", "websocket_send_after_close"],
  ["Network connection lost.", "network_connection_lost"],
  ["The operation was aborted.", "aborted"],
  ["The user aborted a request.", "aborted"],
  ["Converting circular structure to JSON", "json_circular"],
  ["Do not know how to serialize a BigInt", "json_bigint"],
  ["BigInt value can't be serialized in JSON", "json_bigint"],
]);

const RUNTIME_ERROR_SHAPE_TOKENS = new Set([
  "empty", "websocket_send_after_close", "network_connection_lost", "aborted",
  "json_circular", "json_bigint", "unlisted_1_16", "unlisted_17_80", "unlisted_81_240", "unlisted_241_plus",
]);

function boundedRuntimeErrorShape(error: unknown): string {
  if (!(error instanceof Error) || typeof error.message !== "string" || error.message.length === 0) return "empty";
  const known = RUNTIME_ERROR_SHAPES.get(error.message);
  if (known) return known;
  // V8 continues the circular-structure sentence with a constructor path.
  // That tail can name a type; the token stops at the fixed prefix.
  if (error.message.startsWith("Converting circular structure to JSON")) return "json_circular";
  const length = error.message.length;
  return length <= 16 ? "unlisted_1_16" : length <= 80 ? "unlisted_17_80"
    : length <= 240 ? "unlisted_81_240" : "unlisted_241_plus";
}

/** The class, call sites and shape a console capture already recorded. Anything else is dropped. */
export function runtimeSessionOriginMetadata(extra: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const errorClass = extra.errorClass;
  if (typeof errorClass === "string" &&
      /^(?:string|number|boolean|undefined|object|function|symbol|bigint|[A-Za-z_$][\w$]{0,79})$/u.test(errorClass)) {
    lines.push(`Runtime error class: ${errorClass}`);
  }
  const origin = extra.origin;
  if (typeof origin === "string" &&
      /^(?:[A-Za-z_$][\w$.<>]{0,119})(?:,[A-Za-z_$][\w$.<>]{0,119}){0,3}$/u.test(origin)) {
    lines.push(`Runtime error origin: ${origin}`);
  }
  if (typeof extra.errorShape === "string" && RUNTIME_ERROR_SHAPE_TOKENS.has(extra.errorShape)) {
    lines.push(`Runtime error shape: ${extra.errorShape}`);
  }
  return lines;
}

const CLIENT_FAILURES = {
  machine_activation_fenced: ["This Machine is still recovering and is fenced from new work until activation is confirmed.", "daemon.activation"],
  machine_activation_context_required: ["Machine Daemon activation requires a recovering connection", "daemon.activation"],
  machine_delivery_binding_stale: ["Machine Daemon delivery binding is stale; reconnect required", "daemon.delivery"],
  machine_credential_mismatch: ["Machine Daemon credential does not match its enrolled identity", "daemon.authenticate"],
  /* Daemon protocol fences in PostgresMachineDaemonPort.execute, named instead of an unclassified Error (XMATRIX-HUB-AX). */
  machine_command_lease_evidence_required: ["Machine Daemon command requires its lease evidence", "daemon.report"],
  machine_report_unsupported: ["Machine Daemon result does not come from a capable connection", "daemon.report"],
  machine_quota_probe_stale: ["Quota probe result belongs to an earlier connection", "daemon.report"],
  channel_access_changed: ["You no longer have access to this Channel", "authority.access"],
  human_auth_invalid: ["Your sign-in expired or is not valid here. Sign in again.", "relay.authenticate"],
  human_rate_limited: ["Too many connections from this account. Reconnecting shortly.", "relay.authenticate"],
  runtime_cell_foreign: ["This connection named another account's Runtime cell. Reconnect with your own account.", "relay.authenticate"],
  agent_run_credential_required: ["An Agent Instance run credential is required", "relay.authenticate"],
  agent_run_credential_invalid: ["The Agent run credential is invalid or expired. Reconnect with a fresh credential.", "relay.authenticate"],
  agent_run_binding_mismatch: ["Agent credential does not match the live Authority run", "relay.validate_binding"],
  agent_run_not_live: ["The Agent Run is no longer active. Refresh its status before retrying.", "relay.validate_binding"],
  agent_instance_not_live: ["The Agent Instance is no longer active. Refresh its status before retrying.", "relay.validate_binding"],
  agent_connection_superseded: ["Agent Instance connection was superseded; reconnect required", "relay.replace_connection"],
  agent_delivery_binding_stale: ["Agent Instance live delivery binding is stale; reconnect required", "relay.bind_delivery"],
  agent_channel_scope_mismatch: ["Agent Instance operation is outside its run-bound channel", "authority.access"],
  invalid_agent_message_fields: ["Agent message contains unsupported fields", "request.validate"],
  invalid_channel_activity: ["Channel activity report is malformed", "request.validate"],
  /* A runtime from before plans were retired still reports them; it is refused, not a fault. */
  channel_activity_retired: ["Plan activity is no longer recorded", "request.validate"],
} as const;

// An expired sign-in or run credential, a reconnect after a Run or Instance
// already ended, or a redial over the limit, is the client's ordinary state,
// not a Hub fault.
const ORDINARY_CLIENT_FAILURES = new Set<keyof typeof CLIENT_FAILURES>([
  "human_auth_invalid", "human_rate_limited", "agent_run_credential_invalid",
  "agent_run_not_live", "agent_instance_not_live", "channel_activity_retired",
  "machine_quota_probe_stale",
  // Live delivery or signal fanout after the socket was replaced/closed
  // (XMATRIX-HUB-7P): the caller must reconnect; the Hub has not failed.
  "agent_delivery_binding_stale",
]);

/** Only an owning boundary may choose this finite code; no exception text is public copy. */
export class RuntimeClientOperationError extends Error {
  readonly failure: RuntimeOperationFailure;
  readonly publicMessage: string;
  /** The client's ordinary state: logged, never reported as a Hub error. */
  readonly ordinary: boolean;
  constructor(
    code: keyof typeof CLIENT_FAILURES,
    evidence?: AgentBindingFailure | { readonly reason?: string; readonly clientVersion?: string },
  ) {
    const [message, stage] = CLIENT_FAILURES[code];
    super(message);
    this.publicMessage = message;
    this.failure = { code, stage, diagnosticId: `diag_${crypto.randomUUID()}`, retryable: false };
    this.ordinary = ORDINARY_CLIENT_FAILURES.has(code);
    const binding = evidence && "source" in evidence ? evidence : undefined;
    const reason = evidence && "reason" in evidence && typeof evidence.reason === "string" &&
      AUTHORITY_CODE.test(evidence.reason) ? evidence.reason : undefined;
    // HUB-F9: a release-shaped handshake version rides the rejection title, so the
    // next event shows whether the sender is a pre-fix CLI or a build that already clamps.
    const clientVersion = evidence && "clientVersion" in evidence &&
      typeof evidence.clientVersion === "string" && CLIENT_RELEASE_VERSION.test(evidence.clientVersion)
      ? evidence.clientVersion : undefined;
    const bindingReported = code === "agent_run_binding_mismatch" && binding !== undefined;
    if (bindingReported) reportAgentBindingFailure(this, this.failure.diagnosticId, binding);
    const logged = reason || clientVersion
      ? { ...this.failure, ...(reason ? { reason } : {}), ...(clientVersion ? { clientVersion } : {}) }
      : this.failure;
    (this.ordinary || bindingReported ? console.warn : console.error)(
      "xMatrix runtime product rejection",
      logged,
    );
  }
}

const APPROVAL_MESSAGES: Record<string, string> = {
  secret_not_found: "A required secret has not been saved. Refresh the approval card, enter and save its secret value, then approve again.",
  secret_not_admitted: "This Agent's registration no longer allows a requested secret. Ask the agent to submit the request again; approving it admits the secret.",
  request_expired: "This approval request expired after 10 minutes. Ask the agent to submit a new request.",
  request_not_found: "This approval request is no longer available. Ask the agent to submit a new request.",
  request_already_decided: "This request has already been approved or denied. Check its latest status in the channel.",
  request_machine_mismatch: "This request belongs to a different Machine. Open the original request card.",
  invalid_remember_policy: "This approval option is invalid. Refresh the request card and try again.",
  persistent_secret_approval_forbidden: "Requests with secrets can only be approved once or for this instance.",
  unsafe_request_prefix: "This command cannot use a remembered prefix. Choose Once or Remember exact.",
  request_context_unavailable: "The matching live instance or complete request context is unavailable. Ask the agent to submit a new request.",
  request_context_mismatch: "The request no longer matches its live instance. Ask the agent to submit a new request.",
  machine_command_stale_lease: "The command lease is stale or no longer held by this Machine. Refresh its command status before retrying.",
  machine_command_lease_required: "This command requires its current lease. Refresh the Machine connection before retrying.",
  machine_command_not_leased: "This command is no longer leased. It may already be complete; check its recorded status.",
  machine_offline: "The Machine is offline. Reconnect it and check the original request's status.",
};

/** The copy a socket client sees for a failure: its approval or client message, else the fallback. */
export function runtimeOperationMessage(error: unknown, fallback: string): string {
  if (error instanceof RuntimeClientOperationError) return error.publicMessage;
  const rejected = authorityOperationError(error);
  return rejected instanceof RuntimeApprovalOperationError ? rejected.publicMessage : fallback;
}

/** Retains the existing approval copy through the same typed socket boundary. */
export class RuntimeApprovalOperationError extends RuntimeAuthorityOperationError {
  readonly publicMessage: string;
  constructor(operation: string, status: number, body: Record<string, unknown>) {
    const known = typeof body.code === "string" && Object.hasOwn(APPROVAL_MESSAGES, body.code);
    super(operation, status, known ? body : {});
    const code = known ? body.code as string : "runtime.authority_rejected";
    const retryable = typeof body.retryable === "boolean" ? String(this.failure.retryable) : "unknown";
    this.publicMessage = `${known ? APPROVAL_MESSAGES[code] : "The Machine request could not be processed."} (code=${code}, retryable=${retryable}, status=${status})`;
  }
}

export type RuntimeFailureStage = "relay.authenticate" | "relay.validate_binding" |
  "relay.replace_connection" | "relay.send_confirmation" | "relay.bind_delivery" | "relay.publish_presence";
