import { startupNoticePlan } from "@xmatrix/core-mbt";
import { HARNESS_SESSION_IN_USE, HARNESS_SIGNED_OUT_NOTICE_KIND, harnessSignedOutSentence, publicMachineStartupFailure, sha256Hex,
  type HarnessSignedOut, type RepositoryBaseline } from "@xmatrix/protocol";
import { recordRepeatedAgentProblem } from "./agent-problem-notice";
import { appendChannelMessage } from "./channel-messages";
import { recordCommandResult } from "./command-result";
import { humanizeMachineRunFailureDetail, machineStopFailureCode } from "./machine-run-failure";
import { XMATRIX_SYSTEM_AVATAR_URL, XMATRIX_SYSTEM_LABEL } from "./xmatrix-system-identity";
import type { Env } from "./types";

export interface MachineRunFailureNotice {
  runId: string; channelId: string; agentName: string; detail: string; phase?: string;
  /** The Agent's harness, which gives the notice its face (protocol faces.ts). */
  harness?: string;
  /** The summon that started the Run: the failure answers on its chip. */
  sourceMessageId?: string;
  ownerUserId: string; ownerEmail: string; machineId: string; hostId: string;
  /** The owner's name for the Machine; the notice names nothing else. */
  machineName?: string;
}

/** " on <Machine>" as its owner named it. A hostname is an observation and
 * never names a Machine, so a notice without the name names no machine. */
function onMachine(input: { machineName?: string }): string {
  const name = input.machineName?.trim();
  return name ? ` on ${name}` : "";
}

/** A Machine notice is written under its owner's authority and shown as xMatrix. */
function systemNoticeAuthor(input: { ownerUserId: string; ownerEmail: string }) {
  return { principal: { kind: "user", id: input.ownerUserId },
    senderSnapshot: { identityId: `user:${input.ownerUserId}`, kind: "user", userId: input.ownerUserId,
      email: input.ownerEmail, label: XMATRIX_SYSTEM_LABEL, name: XMATRIX_SYSTEM_LABEL,
      avatarUrl: XMATRIX_SYSTEM_AVATAR_URL } };
}

/**
 * A startup failure notice is stable per Run: a replay retries the append and
 * never adds another notice. A session another live process still holds fails
 * every later Run of that Instance the same way until the holder ends, so that
 * failure is stable per Instance, Channel and holder (the detail names it):
 * the Channel hears it once, not once per message (#2050). Returns the
 * Instance such a failure is keyed by.
 */
function heldSessionInstanceId(input: MachineRunFailureNotice, code: string): string | undefined {
  if (code !== HARNESS_SESSION_IN_USE) return undefined;
  const at = input.runId.lastIndexOf("#");
  return at > 0 ? input.runId.slice(0, at) : input.runId;
}

export async function machineRunFailureNoticeCommand(input: MachineRunFailureNotice) {
  const detail = String(input.detail || "").trim() || "Unknown startup failure";
  const humanized = humanizeMachineRunFailureDetail(detail);
  const heldBy = heldSessionInstanceId(input, humanized.code);
  // Every Run that fails on the same held session sends this same command, so
  // it names the Instance, never one of its Runs.
  const digest = await sha256Hex(heldBy === undefined ? input.runId
    : `${HARNESS_SESSION_IN_USE}\0${input.channelId}\0${heldBy}\0${humanized.summary}`);
  return {
    commandId: `machine-run-failure-notice:${digest}`.slice(0, 200),
    messageId: `system:machine-run-failure:${digest}`.slice(0, 200), channelId: input.channelId,
    body: [`Couldn't start @${input.agentName}${onMachine(input)}${input.phase ? ` during ${input.phase}` : ""}.`,
      "", humanized.summary, ...(humanized.action ? ["", humanized.action] : [])].join("\n"),
    messageKind: "xmatrix.system.runtime-failure", ...systemNoticeAuthor(input),
    residual: { appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
      source: "machine_run_failure", agentName: input.agentName, ...(heldBy === undefined ? { runId: input.runId } : { instanceId: heldBy }), machineId: input.machineId, machineOwnerUserId: input.ownerUserId, machineName: input.machineName,
      failureCode: humanized.code, failureDetail: humanized.summary,
      ...(input.harness ? { harness: input.harness } : {}),
      ...(input.phase ? { statusPhase: input.phase } : {}) } },
  };
}

export async function publishMachineRunFailureNotice(env: Env, input: MachineRunFailureNotice): Promise<void> {
  const command = await machineRunFailureNoticeCommand(input);
  // A summon's chip records one note per failure key, so later Runs failing
  // on the same held session add nothing to the message that asked.
  const code = command.residual.appMetadata.failureCode;
  const plan = startupNoticePlan({
    hasSourceMessage: Boolean(input.sourceMessageId),
    isHeldSession: code === HARNESS_SESSION_IN_USE,
  });
  if (plan.postChannelMessage && code !== HARNESS_SESSION_IN_USE &&
      await recordRepeatedAgentProblem(env, { ownerUserId: input.ownerUserId, command })) return;
  await deliverMachineNotice(env, command, input, "startup-failure",
    plan.dedupeScope === "instance" ? command.messageId : undefined, code);
}

/**
 * A start its program refused as signed out: the sign-in, in the conversation
 * where the start failed, and the summon to send again once it is signed in
 * (HARNESS_SIGNED_OUT_NOTICE_KIND). Stable per Run, so a replay adds nothing.
 */
export async function signedOutStartNoticeCommand(input: Omit<MachineRunFailureNotice, "detail" | "phase" | "hostId"> & {
  signedOut: HarnessSignedOut; sourceMention?: string }) {
  const digest = await sha256Hex(input.runId);
  const summon = input.sourceMessageId && input.sourceMention
    ? { sourceMessageId: input.sourceMessageId, sourceMention: input.sourceMention } : undefined;
  return {
    commandId: `machine-run-signed-out-notice:${digest}`.slice(0, 200),
    messageId: `system:machine-run-signed-out:${digest}`.slice(0, 200), channelId: input.channelId,
    body: `Couldn't start @${input.agentName}${onMachine(input)}. ${harnessSignedOutSentence(input.signedOut)} ` +
      `Sign it in from here${summon ? ", then it can take this request" : ""}.`,
    messageKind: "xmatrix.system.runtime-failure", ...systemNoticeAuthor(input),
    residual: { appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, runId: input.runId,
      kind: HARNESS_SIGNED_OUT_NOTICE_KIND, signedOut: input.signedOut, ...summon } },
  };
}

export async function publishSignedOutStartNotice(env: Env,
  input: Parameters<typeof signedOutStartNoticeCommand>[0]): Promise<void> {
  const command = await signedOutStartNoticeCommand(input);
  if (await recordRepeatedAgentProblem(env, { ownerUserId: input.ownerUserId, command })) return;
  await appendChannelMessage(env, command.channelId, command);
}

/**
 * A Machine fact about a Run a message asked for answers on that message's
 * chip, recorded on the message, never posted as another one. A Run nothing in
 * the Channel asked for (a stop from elsewhere) still says it
 * as a notice, because nothing else would.
 */
async function deliverMachineNotice(env: Env, command: Record<string, unknown> & { channelId: string; body: string },
  input: { runId: string; sourceMessageId?: string }, key: string, noteKey = input.runId, code?: string): Promise<void> {
  const plan = startupNoticePlan({ hasSourceMessage: Boolean(input.sourceMessageId), isHeldSession: false });
  if (plan.postChannelMessage) {
    await appendChannelMessage(env, command.channelId, command);
    return;
  }
  await recordCommandResult(env, { channelId: command.channelId, messageId: input.sourceMessageId!,
    key: `${key}:${noteKey}`, entry: { note: { text: command.body, runId: input.runId, ...(code ? { code } : {}) } } });
}

/** The same message went to another Agent after a failed start. Stable per
 * failed Run, so a replay never adds a second line. */
export async function startupFallbackNoticeCommand(input: {
  runId: string; channelId: string; agentName: string; ownerUserId: string; ownerEmail: string;
}) {
  const digest = await sha256Hex(input.runId);
  return {
    commandId: `startup-fallback-notice:${digest}`.slice(0, 200),
    messageId: `system:startup-fallback:${digest}`.slice(0, 200), channelId: input.channelId,
    body: `@${input.agentName} is taking this request instead.`,
    messageKind: "xmatrix.system.runtime-failure", ...systemNoticeAuthor(input),
    residual: { appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
      source: "startup_fallback", runId: input.runId } },
  };
}

export async function publishStartupFallbackNotice(env: Env,
  input: Parameters<typeof startupFallbackNoticeCommand>[0] & { sourceMessageId?: string }): Promise<void> {
  await deliverMachineNotice(env, await startupFallbackNoticeCommand(input), input, "startup-fallback");
}

export interface MachineStopResultNotice {
  runId: string; controlKey: string; channelId: string; agentName: string; ok: boolean; detail?: string;
  ownerUserId: string; ownerEmail: string; machineId: string; hostId: string;
  machineName?: string;
  startupFailed?: boolean;
  /** The stop command that asked for this stop: the result answers on its chip. */
  sourceMessageId?: string;
  /** Why a stop nothing in the Channel asked for happened. */
  cause?: MachineStopCause;
}

/** A stop's cause as the Run's shard recorded it: a registration withdrawal's
 * code (`registration_<reason>`) or `instance_deleted`, with the people involved. */
export interface MachineStopCause { code: string; actorName?: string; ownerName?: string; launcherName?: string }

/** The cause in words, naming who did it where the Space knows them. An
 * unknown code says nothing rather than guess. */
export function machineStopCauseText(cause: MachineStopCause | undefined): string | undefined {
  if (!cause) return undefined;
  const actor = cause.actorName ?? "Someone", owner = cause.ownerName ?? "Its owner";
  switch (cause.code) {
    case "registration_disabled": return `${actor} turned this Agent off in this Space.`;
    case "registration_revoked": return `${cause.actorName ?? owner} withdrew this Agent from this Space.`;
    case "registration_not_granted": return "This Agent is no longer granted to this Space.";
    case "registration_environment_disabled": return `${owner} turned this Agent off on its Machine.`;
    case "registration_membership":
      return `${cause.ownerName ?? "This Agent's owner"} is no longer a member of this Space, so it can't run here.`;
    case "registration_caller":
      return `${cause.launcherName ?? "Whoever started it"} can no longer start Agents in this Space.`;
    case "registration_stale_authorization":
      return `${actor} changed this Agent's access in this Space, so this Run can't continue.`;
    case "registration_resources":
      return `${actor} narrowed what this Agent may use in this Space below what this Run uses.`;
    case "registration_run_terminal": return "Its Run had already ended; this cleaned up the process left behind.";
    case "instance_deleted": return `${owner} deleted this Instance.`;
    case "channel_not_found": return "Its Channel no longer exists.";
    default: return cause.code.startsWith("channel_")
      ? `${cause.launcherName ?? "Whoever started it"} no longer has access to this Channel.` : undefined;
  }
}

/** Stable per stop and outcome. The daemon's error passes the same boundary
 * redaction as a startup failure (credentials, URL secrets, local paths), so
 * the notice shows the originating error rather than pointing at a log. */
export async function machineStopResultNoticeCommand(input: MachineStopResultNotice) {
  const outcome = input.ok ? "completed" : "failed";
  const digest = await sha256Hex(`${input.controlKey}\0${outcome}`);
  const body = input.ok
    ? input.startupFailed
      ? `Startup failed for @${input.agentName}${onMachine(input)}. Cleanup confirmed no process remains. See the startup failure notice or invocation details for the cause.`
      : [`Stopped @${input.agentName}${onMachine(input)}.`, machineStopCauseText(input.cause),
        "The Machine confirmed the process tree is terminated."].filter(Boolean).join(" ")
    : [[`Couldn't stop @${input.agentName}${onMachine(input)}.`, machineStopCauseText(input.cause)].filter(Boolean).join(" "), "",
      publicMachineStartupFailure(input.detail)?.summary ?? "The Machine reported the stop failed without an error.", "",
      "The process may still be running. Retry the stop."].join("\n");
  return {
    commandId: `machine-stop-result-notice:${digest}`.slice(0, 200),
    messageId: `system:machine-stop-result:${digest}`.slice(0, 200), channelId: input.channelId, body,
    messageKind: "xmatrix.system.stop-result", ...systemNoticeAuthor(input),
    residual: { appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
      source: "machine_stop_result", runId: input.runId, machineId: input.machineId, machineOwnerUserId: input.ownerUserId, machineName: input.machineName,
      stopOutcome: outcome, ...(input.startupFailed ? { startupFailed: true } : {}),
      ...(input.cause ? { stopCause: input.cause.code } : {}),
      ...(input.ok ? {} : { stopFailureCode: machineStopFailureCode(String(input.detail || "").trim()) }) } },
  };
}

export async function publishMachineStopResultNotice(env: Env, input: MachineStopResultNotice): Promise<void> {
  // Routine clean stop confirmations without a source command or external revocation cause
  // are already reflected in Instance collaborator state; never append a standalone prose row.
  if (!input.sourceMessageId && input.ok && !input.startupFailed && !input.cause) return;
  await deliverMachineNotice(env, await machineStopResultNoticeCommand(input), input, "stop-result");
}

/** Once per checkout/base in this Channel, including report replays and later
 * reborns. Only immutable base facts enter the command; remote tips change. */
export async function repositoryBaselineNoticeCommand(input: {
  channelId: string; ownerUserId: string; ownerEmail: string; baseline: RepositoryBaseline;
}) {
  if (input.baseline.relationship !== "diverged" || !input.baseline.noticeKey || !input.baseline.remote) {
    throw new TypeError("A repository continuity notice requires proven divergence");
  }
  const digest = await sha256Hex(`${input.channelId}\0${input.baseline.noticeKey}`);
  return {
    commandId: `repository-baseline-notice:${digest}`, messageId: `system:repository-baseline:${digest}`,
    channelId: input.channelId, ...systemNoticeAuthor(input), messageKind: "xmatrix.system.repository-continuity",
    body: `This continued task's recorded base ${input.baseline.baseRef} @ ${input.baseline.baseOid} is no longer an ancestor of the confirmed remote default branch. The checkout and uncommitted work have been preserved. Before publishing, check the current remote history and avoid reintroducing removed commits.`,
    residual: { appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true,
      source: "repository_baseline", noticeKey: input.baseline.noticeKey,
      baseRef: input.baseline.baseRef, baseOid: input.baseline.baseOid } },
  };
}

export async function publishRepositoryBaselineNotice(env: Env, input: Parameters<typeof repositoryBaselineNoticeCommand>[0]): Promise<void> {
  await appendChannelMessage(env, input.channelId, await repositoryBaselineNoticeCommand(input));
}
