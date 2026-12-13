import { publishChannelInvocationsChanged, publishChannelPresenceChanged, runInstanceId } from "./channel-live-judgment";
import { agentPresetById, cleanRepositoryBaseline } from "@xmatrix/protocol";
import { PostgresMachineLifecycleRepository, RuntimeControlError, type AuthorityDatabase } from "@xmatrix/db";

import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { scheduleChannelAbout } from "./channel-about-schedule";
import { isRecoverableLaunchFailure } from "./live-run-admission";
import { publishMachineRunFailureNotice, publishMachineStopResultNotice, publishRepositoryBaselineNotice,
  publishSignedOutStartNotice, publishStartupFallbackNotice, type MachineStopCause } from "./machine-run-failure-notice";
import { dispatchStartupFallback } from "./registration-launch-dispatch";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import {
  POSTGRES_AUTHORITY_TIMEOUTS,
  postgresOptionalRequestText,
  postgresRequestObject,
  postgresRequestText,
} from "./postgres-authority-http";
import { machineRunStartupFailureDetail, machineSpawnRepoPoolMetadata } from "./machine-run-failure";
import type { Env } from "./types";

function invalid(field: string): RuntimeControlError {
  return new RuntimeControlError("invalid_runtime_request", 400, `${field} is invalid`);
}

function object(value: unknown, field = "request body"): Record<string, unknown> {
  return postgresRequestObject(value, () => invalid(field));
}

function text(value: unknown, field: string, maximumBytes = 300): string {
  return postgresRequestText(value, () => invalid(field), maximumBytes);
}

function optionalHostname(value: unknown): string {
  return postgresOptionalRequestText(value, () => invalid("hostname"), 160);
}

function optionalMachineName(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 160) : undefined;
}

type StartupFailureDependencies = { startupFallback?: typeof dispatchStartupFallback;
  failed?: typeof publishMachineRunFailureNotice; handedOn?: typeof publishStartupFallbackNotice;
  signedOutStart?: typeof publishSignedOutStartNotice };

/**
 * What a Run that failed to start owes its Channel. Its failure is said on the
 * summon that asked for it, and an `@auto` summon's work goes to the
 * next-ranked Agent, once (its command is per Run, so a replay of the report
 * recovers that launch). A start its program refused as signed out is answered
 * with its sign-in instead, and with the summon to send again unless another
 * Agent already has the message.
 */
export async function answerStartupFailure(env: Env, context: Record<string, unknown>,
  failure: { detail: string; phase?: string }, ownerEmail: string, dependencies: StartupFailureDependencies = {}): Promise<void> {
  const notice = {
    runId: text(context.runId, "runId"), channelId: text(context.channelId, "channelId"),
    ownerUserId: text(context.ownerUserId, "ownerUserId"), ownerEmail,
    agentName: text(context.agentName, "agentName"), machineId: text(context.machineId, "machineId"),
    ...(typeof context.harness === "string" && context.harness ? { harness: context.harness } : {}),
    machineName: optionalMachineName(context.machineName),
    ...(typeof context.sourceMessageId === "string" ? { sourceMessageId: context.sourceMessageId } : {}),
  };
  const signedOut = context.signedOut === true && notice.harness ? { harness: notice.harness,
    program: agentPresetById(notice.harness)?.displayName ?? notice.harness, machineId: notice.machineId,
    ...(notice.machineName ? { machineName: notice.machineName } : {}) } : undefined;
  if (!signedOut) await (dependencies.failed ?? publishMachineRunFailureNotice)(env, {
    ...notice, hostId: optionalHostname(context.hostId), ...failure });
  const handed = await (dependencies.startupFallback ?? dispatchStartupFallback)(env, {
    channelId: notice.channelId, runId: notice.runId });
  if (handed) await (dependencies.handedOn ?? publishStartupFallbackNotice)(env, { runId: notice.runId,
    channelId: notice.channelId, agentName: handed.agentName, ownerUserId: notice.ownerUserId, ownerEmail,
    ...(notice.sourceMessageId ? { sourceMessageId: notice.sourceMessageId } : {}) });
  if (signedOut) await (dependencies.signedOutStart ?? publishSignedOutStartNotice)(env, { ...notice, signedOut,
    ...(!handed && typeof context.sourceMention === "string" ? { sourceMention: context.sourceMention } : {}) });
}

/**
 * Whether a `machine_execution_report` payload carries a finite `finishedAtMillis`
 * timestamp (nested under `payload.report` on the live wire format, with top-level
 * fallback for legacy/synthetic payloads).
 */
export function executionReportFinishedTurn(payload: Record<string, unknown>): boolean {
  const report = payload.report && typeof payload.report === "object" && !Array.isArray(payload.report)
    ? payload.report as Record<string, unknown>
    : undefined;
  const finishedAtMillis = report?.finishedAtMillis ?? payload.finishedAtMillis;
  return typeof finishedAtMillis === "number" && Number.isFinite(finishedAtMillis);
}

/**
 * Records one Run lifecycle event its daemon reported — a spawn, stop, reply
 * recovery or cleanup result — on the Run's Space shard. A recoverable spawn
 * failure re-queues its Launch and wakes the Channel coordinator to offer it
 * again; an unrecoverable start failure and a stop result each leave a notice
 * in the Run's Channel.
 */
export async function machineRunLifecycleReport(
  env: Env,
  input: Record<string, unknown>,
  dependencies: { database?: AuthorityDatabase; scheduleAbout?: typeof scheduleChannelAbout } & StartupFailureDependencies = {},
): Promise<Record<string, unknown>> {
  const database = dependencies.database ?? createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-runtime", ...POSTGRES_AUTHORITY_TIMEOUTS });
  const payload = object(input.payload, "payload");
  const value = await new PostgresMachineLifecycleRepository(database).apply({
    commandId: text(input.commandId, "commandId", 200),
    ownerUserId: text(input.ownerUserId, "ownerUserId", 200),
    machineId: text(input.machineId, "machineId", 160),
    hostId: optionalHostname(input.hostId),
    connectionEpoch: input.connectionEpoch === undefined ? undefined : Number(input.connectionEpoch),
    channelId: text(input.channelId, "channelId", 300),
    principal: object(input.principal, "principal"),
    eventType: text(input.eventType, "eventType", 80),
    payload,
    recoverableLaunchFailure: isRecoverableLaunchFailure(payload.error),
    repositoryBaseline: input.eventType === "machine_spawn_result" ? cleanRepositoryBaseline(
      payload.metadata && typeof payload.metadata === "object" ? (payload.metadata as Record<string, unknown>).repositoryBaseline : undefined) : undefined,
    repoPool: input.eventType === "machine_spawn_result" ? machineSpawnRepoPoolMetadata(payload) : undefined,
    preserveInstanceForReborn: input.runLifecycleStopPurpose === "reborn-predecessor",
  });
  // A Run the report changed, a recorded execution or a stop result moves a summon's, stop's or reply's chip.
  const channelId = text(input.channelId, "channelId", 300);
  if (value.reused !== true && (input.eventType === "machine_execution_report" && value.status === "recorded" ||
      input.eventType === "machine_stop_result" ||
      (Array.isArray(value.changedRunIds) && value.changedRunIds.length > 0))) {
    await publishChannelInvocationsChanged(env, channelId);
  }
  // When an Agent turn finishes (including live-doc turns that only edited a block in place
  // without appending a new message), schedule a short debounced Channel About refresh.
  if (
    value.reused !== true &&
    input.eventType === "machine_execution_report" &&
    value.status === "recorded" &&
    executionReportFinishedTurn(payload)
  ) {
    await (dependencies.scheduleAbout ?? scheduleChannelAbout)(env, { channelId, event: { kind: "final_turn" } }).catch(() => undefined);
  }
  // A turn that ended without answering the Norn request it took, or a Run that stopped/exited
  // while holding an open Norn request: wake the Channel's Norn coordinator immediately.
  const runEnded = value.reused !== true && (input.eventType === "machine_run_exited" || input.eventType === "machine_stop_result" ||
    (input.eventType === "machine_run_snapshot" && Array.isArray(value.changedRunIds) && value.changedRunIds.length > 0));
  if (value.nornRequestAbandoned === true || runEnded) {
    await wakeAgentLaunchCoordinator(env, text(input.channelId, "channelId", 300), ["norn"]);
  }
  // An exit or stop result records whether the Instance rests, and a snapshot
  // reconciles the ones that ended unreported: the Channel's lists learn how
  // its Agents stand from this push, never by reading again.
  if (runEnded) {
    const runIds = [...(Array.isArray(value.changedRunIds) ? value.changedRunIds.map(String) : []),
      ...(typeof payload.runId === "string" ? [payload.runId] : [])];
    await publishChannelPresenceChanged(env, text(input.channelId, "channelId", 300),
      runIds.flatMap((runId) => runInstanceId(runId) ?? []));
  }
  if (input.eventType === "machine_spawn_result" && payload.ok !== true &&
      isRecoverableLaunchFailure(payload.error)) {
    await wakeAgentLaunchCoordinator(env, text(input.channelId, "channelId", 300), ["runTerminal", "reborn"]);
  }
  const ownerEmail = (ownerUserId: unknown) => typeof input.ownerEmail === "string"
    ? input.ownerEmail : `${String(ownerUserId)}@unknown.invalid`;
  if ("startupFailureNoticeContext" in value) {
    const failure = machineRunStartupFailureDetail(String(input.eventType), payload);
    if (failure && !isRecoverableLaunchFailure(failure.detail)) {
      const context = object(value.startupFailureNoticeContext, "startupFailureNoticeContext");
      await answerStartupFailure(env, context, failure, ownerEmail(context.ownerUserId), dependencies);
    }
  }
  if ("repositoryBaselineNoticeContext" in value) {
    const context = object(value.repositoryBaselineNoticeContext, "repositoryBaselineNoticeContext");
    const baseline = cleanRepositoryBaseline(context.baseline);
    if (baseline?.relationship === "diverged" && baseline.noticeKey) {
      await publishRepositoryBaselineNotice(env, {
        channelId: text(context.channelId, "channelId"), ownerUserId: text(context.ownerUserId, "ownerUserId"),
        ownerEmail: ownerEmail(context.ownerUserId), baseline,
      });
    }
    delete value.repositoryBaselineNoticeContext;
  }
  if ("stopResultNoticeContext" in value) {
    const context = object(value.stopResultNoticeContext, "stopResultNoticeContext");
    // The lifecycle report is already durable; a notice failure must not
    // make the daemon retry it. Its stable ids make a replay safe.
    await publishMachineStopResultNotice(env, {
      runId: text(context.runId, "runId"), controlKey: text(context.controlKey, "controlKey"),
      channelId: text(context.channelId, "channelId"), agentName: text(context.agentName, "agentName"),
      ok: context.ok === true, ...(typeof context.detail === "string" ? { detail: context.detail } : {}),
      ...(context.startupFailed === true ? { startupFailed: true } : {}),
      ownerUserId: text(context.ownerUserId, "ownerUserId"), ownerEmail: ownerEmail(context.ownerUserId),
      machineId: text(context.machineId, "machineId"), hostId: optionalHostname(context.hostId),
      machineName: optionalMachineName(context.machineName),
      ...(typeof context.sourceMessageId === "string" ? { sourceMessageId: context.sourceMessageId } : {}),
      ...(context.stopCause && typeof context.stopCause === "object" ? { cause: context.stopCause as MachineStopCause } : {}),
    }).catch(error => console.error("Machine Daemon stop result notice append failed", {
      runId: context.runId, channelId: context.channelId, error: error instanceof Error ? error.message : String(error) }));
    delete value.stopResultNoticeContext;
  }
  return value;
}
