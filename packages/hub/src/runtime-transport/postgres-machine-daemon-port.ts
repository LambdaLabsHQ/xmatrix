import { harnessRegistryForConnect } from "../harness-registry-delivery";
import { plainRecord, sha256Hex, type SerializedMachineDaemon, type TextTaskResult } from "@xmatrix/protocol";
import { reportError, sendErrorReports } from "@xmatrix/protocol/error-reporting";
import { machineHostnameObservation } from "../machine-hostname-observation";
import type {
  MachineDaemonClientMessage, MachineDaemonCommandCompletionAcked, MachineDaemonConnectMessage,
  MachineDaemonServerMessage, MachineDaemonTextTaskResultReport,
} from "@xmatrix/protocol/connections/machine-daemon";
import {
  buildMachineConnectCommandJson, buildMachineSessionCommandJson, buildSpawnLaunchUpdateJson,
  claimLeaseMsMbt, computeEffectiveClaimCommandTypesMbt, extractProbeChangedHarnessesJson,
  machineLeaseKeyMbt, parseActivationReceiptJson, parseSerializedDaemonJson, planMachineExecuteRouteMbt,
  planPositiveIntOrFallbackMbt, planPostExecuteAckJson, planRunLifecyclePostActionMbt,
  planSnapshotChannelsJson, routeIdentityKeyMbt, validateTerminalInstanceIdsJson,
} from "#mbt/runtime_transport_tail";
import { machineDaemonCommandPrincipal, verifyMachineDaemonCredential, type MachineDaemonPrincipal } from "../connections/machine-daemon/auth";
import type { Env } from "../types";
import { channelAboutAnswered, channelAboutRequest } from "../channel-about";
import { memoryOrganizerAnswered } from "../memory-organizer";
import { memoryOrganizerRequest } from "../memory-organizer-policy";
import { spaceDreamAnswered } from "../space-dream";
import { spaceDreamRequest } from "../space-dream-policy";
import { machineDaemonRouteKey, type MachineDaemonAuthorityPrincipal, type MachineDaemonRuntimeSession, type MachineDaemonSocketBackend } from "./machine-daemon-port";
import { recordValue, runtimeCommandId } from "./runtime-messages";
import { recordAgentLaunchStage } from "../postgres-observability";
import { isRecoverableLaunchFailure } from "../live-run-admission";
import { AgentLaunchHandoverUnavailable, wakeAgentLaunchCoordinator } from "../agent-launch-coordinator-wake";
import { retryablePostgresFailure } from "../postgres-error-classification";
import { wakeMachineChannels } from "../registration-authority-wake";
import { wakeInstancesAwaitingMachine } from "../registration-launch-dispatch";
import { verifyRegistrationQuota, verifyWaitedQuotaOnMachine } from "../quota-waits";
import { pageBriefingAnswered, pageBriefingRequest } from "../page-briefing";
import { pageSummaryAnswered } from "../page-summary-answer";
import type { ScheduledStep } from "../postgres-agent-launch-schedule";
import { machineDaemonCommand } from "../machines";
import { machineRunLifecycleReport } from "../machine-run-lifecycle-report";
import { updateAgentLaunch } from "../runtime";
import { RuntimeClientOperationError, supersededMachineDaemonConnection } from "./runtime-operation-failure";
import { assertMachineRegistryCausality } from "./machine-registry-causality";
import { captureServerErrorDiagnostic } from "../server-error-diagnostic";
import { ORDERED_SOCKET_OPERATION_BUDGET_MS } from "./ordered-socket-dispatch";
import { admitInlineSpawnForEnv, enrichRawClaimedCommands, messageRelayLease, optionalString, requiredString, type InlineSpawnAdmitter, type MachineCommandLease } from "./machine-daemon-claimed-commands";
import { shieldJson, unshieldValue } from "../mbt-json";

type ExecutableMessage = Exclude<MachineDaemonClientMessage, MachineDaemonConnectMessage | { type: "ping" } | { type: "refresh_auth" }>;

export interface PostgresMachineDaemonPortDependencies {
  authenticate(token: string): Promise<MachineDaemonPrincipal>;
  daemonCommand(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  runLifecycleReport(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  launchUpdate(input: Parameters<typeof updateAgentLaunch>[1]): Promise<unknown>;
  terminateInstance?(instanceId: string): void;
  observeAgentLaunchStage?(stage: string, outcome: "ok" | "error", durationMs: number): void;
  wakeCoordinator?(channelId: string, work: readonly ScheduledStep[]): Promise<void>;
  keepAlive?(task: Promise<unknown>): void;
  quotaChanged?(route: { ownerUserId: string; machineId: string }): Promise<void>;
  textTaskAnswered?(task: { requestId: string; result: TextTaskResult; ownerUserId: string; machineId?: string }): Promise<void>;
  machineConnected?(route: { ownerUserId: string; machineId: string }): Promise<unknown>;
  harnessSignedIn?(input: { ownerUserId: string; machineId: string; harness: string; readAfter: string }): Promise<unknown>;
  admitInlineSpawn?: InlineSpawnAdmitter;
}

export function reportMachineReconnectWakeFailure(task: string, error: unknown): boolean {
  if (error instanceof AgentLaunchHandoverUnavailable || retryablePostgresFailure(error)) {
    console.warn("Machine reconnect could not wake its Channels", {
      task,
      errorCode: error instanceof Error ? error.name : "unknown",
    });
    return false;
  }
  captureServerErrorDiagnostic("machine.reconnect.wake", error, { task });
  return true;
}

export async function runMachineReconnectWakes(
  tasks: readonly (readonly [string, () => Promise<unknown>])[],
  flushReports: () => Promise<unknown> = () => sendErrorReports(),
): Promise<void> {
  const settled = await Promise.allSettled(tasks.map(([, run]) => run()));
  let reported = false;
  settled.forEach((outcome, index) => {
    if (outcome.status === "rejected" && reportMachineReconnectWakeFailure(tasks[index]![0], outcome.reason)) {
      reported = true;
    }
  });
  if (reported) await flushReports().catch(() => {});
}

export class PostgresMachineDaemonPort implements MachineDaemonSocketBackend {
  private readonly activeLeases = new Map<string, MachineCommandLease>();
  private readonly applyingTextTasks = new Map<string, Promise<void>>();
  private readonly activeRunChannels = new Map<string, string>();
  private readonly snapshotFanouts = new Map<string, { next?: () => Promise<void> }>();

  static fromEnv(input: {
    env: Env; terminateInstance?: (instanceId: string) => void;
    quotaChanged?: PostgresMachineDaemonPortDependencies["quotaChanged"];
    runtimeSelf?: { cellName(): string; fetch(request: Request): Promise<Response> };
    keepAlive?: (task: Promise<unknown>) => void;
  }): PostgresMachineDaemonPort {
    return new PostgresMachineDaemonPort({
      authenticate: (token) => verifyMachineDaemonCredential(token, input.env),
      daemonCommand: (command) => machineDaemonCommand(input.env, command),
      runLifecycleReport: (report) => machineRunLifecycleReport(input.env, report),
      launchUpdate: (update) => updateAgentLaunch(input.env, update),
      machineConnected: (route) => runMachineReconnectWakes([
        ["wake_channels", () => wakeMachineChannels(input.env, route)],
        ["wake_instances", () => wakeInstancesAwaitingMachine(input.env, route)],
        ["verify_quota", () => verifyWaitedQuotaOnMachine(input.env, route)],
      ]),
      harnessSignedIn: ({ ownerUserId, machineId, harness, readAfter }) =>
        verifyRegistrationQuota(input.env, { registrations: [{ ownerUserId, machineId, harness }], readAfter }),
      textTaskAnswered: (task) => channelAboutRequest(task.requestId)
        ? channelAboutAnswered(input.env, task, input.runtimeSelf ? { runtimeSelf: { cellName: input.runtimeSelf.cellName(), fetch: (r) => input.runtimeSelf!.fetch(r) } } : {})
        : memoryOrganizerRequest(task.requestId) ? memoryOrganizerAnswered(input.env, task)
          : spaceDreamRequest(task.requestId) ? spaceDreamAnswered(input.env, task)
            : pageBriefingRequest(task.requestId) ? pageBriefingAnswered(input.env, task) : pageSummaryAnswered(input.env, task),
      terminateInstance: input.terminateInstance,
      quotaChanged: input.quotaChanged,
      observeAgentLaunchStage: (stage, outcome, durationMs) => recordAgentLaunchStage({ env: input.env, stage, outcome, durationMs }),
      wakeCoordinator: (channelId, work) => wakeAgentLaunchCoordinator(input.env, channelId, work),
      admitInlineSpawn: (arg) => admitInlineSpawnForEnv(input.env, arg),
      ...(input.keepAlive ? { keepAlive: input.keepAlive } : {}),
    });
  }

  constructor(private readonly dependencies: PostgresMachineDaemonPortDependencies) {}

  async authenticate(message: MachineDaemonConnectMessage, admit?: (ownerUserId: string) => void) {
    const authenticated = await this.dependencies.authenticate(message.token);
    if (message.machineId !== authenticated.machineId) throw new Error("Machine Daemon credential does not match the Machine");
    admit?.(authenticated.ownerUserId);
    const principal = { ...authenticated, ...machineHostnameObservation(message) };
    const result = await this.dependencies.daemonCommand(machineCommand(principal, message, message.activation ? "recover_connect" : "connect"));
    const activation = plainRecord(result.activation);
    this.machineOnline(principal);
    if (result.registrationQuotaChanged === true) {
      const notified = this.dependencies.quotaChanged?.({ ownerUserId: principal.ownerUserId, machineId: principal.machineId })
        ?.catch((e: unknown) => console.warn("Connect quota change notify failed", { errorCode: e instanceof Error ? e.name : "unknown" }));
      if (notified) this.dependencies.keepAlive?.(notified);
    }
    this.probeChangedHarnesses(principal, result);
    const epoch = planPositiveIntOrFallbackMbt(result.connectionEpoch !== undefined, Number(result.connectionEpoch), -1);
    if (epoch < 1) throw new Error("PostgreSQL returned invalid connectionEpoch");
    return {
      principal,
      connected: {
        type: "machine_daemon_connected" as const,
        daemon: parseSerializedDaemon(recordValue(result.daemon, "daemon")),
        connectionEpoch: epoch,
        ...(activation ? { activation: parseActivationReceipt(activation, message.requestId) } : {}),
        ...harnessRegistryForConnect(message),
      },
    };
  }

  private machineOnline(route: { ownerUserId: string; machineId: string }) {
    const woken = this.dependencies.machineConnected?.({ ownerUserId: route.ownerUserId, machineId: route.machineId })
      ?.catch(async (e: unknown) => {
        if (reportMachineReconnectWakeFailure("machine_connected", e)) await sendErrorReports().catch(() => {});
      });
    if (woken) this.dependencies.keepAlive?.(woken);
  }

  private probeChangedHarnesses(route: { ownerUserId: string; machineId: string }, result: Record<string, unknown>) {
    const plan = JSON.parse(extractProbeChangedHarnessesJson(JSON.stringify(result), new Date().toISOString())) as { harnesses: string[]; readAfter: string };
    for (const harness of plan.harnesses) {
      const probed = this.dependencies.harnessSignedIn?.({ ownerUserId: route.ownerUserId, machineId: route.machineId, harness, readAfter: plan.readAfter })
        ?.catch((e: unknown) => console.warn("Post-sign-in quota probe could not be issued", { errorCode: e instanceof Error ? e.name : "unknown" }));
      if (probed) this.dependencies.keepAlive?.(probed);
    }
  }

  async refresh(token: string): Promise<MachineDaemonAuthorityPrincipal> { return this.dependencies.authenticate(token); }

  async execute(
    session: Readonly<MachineDaemonRuntimeSession>,
    message: ExecutableMessage,
    sendDeferredCompletion?: (reply: MachineDaemonCommandCompletionAcked) => Promise<void>,
  ): Promise<MachineDaemonServerMessage | undefined> {
    const requestId = "requestId" in message && typeof message.requestId === "string" ? message.requestId : undefined;
    const probe = message.type === "machine_quota_probe_result" ? message.probe : undefined;
    const route = planMachineExecuteRouteMbt(
      message.type, session.capabilities, typeof probe?.requestId === "string" ? probe.requestId : "", requestId ?? "",
      typeof probe?.connectionEpoch === "number", typeof probe?.connectionEpoch === "number" ? probe.connectionEpoch : 0, session.connectionEpoch,
    );
    if (route.route === "activation") {
      const result = await this.dependencies.daemonCommand(sessionCommand(session, route.action as "activation_begin" | "activation_prepare" | "activation_advance", message));
      if (message.type === "machine_activation_advance" && message.phase === "active_fenced") this.machineOnline(session.principal);
      return parseActivationReceipt(recordValue(result.activation, "activation"), requestId);
    }
    if (route.route === "lease_renew") {
      const { controlId, requestId: reqId, result } = await this.renewCommandLease(session, message as Extract<MachineDaemonClientMessage, { type: "machine_command_lease_renew" }>);
      return { type: "machine_command_lease_renewed", requestId: reqId, controlId, leaseUntil: requiredString(result.leaseUntil, "leaseUntil") };
    }
    if (route.route === "command_admitted") {
      const admitted = message as Extract<MachineDaemonClientMessage, { type: "machine_command_admitted" }>;
      const t0 = performance.now();
      try {
        const { controlId, requestId: reqId, result } = await this.renewCommandLease(session, admitted);
        if (admitted.launchId && admitted.channelId) {
          await this.dependencies.launchUpdate({ launchId: admitted.launchId, channelId: admitted.channelId, actorUserId: session.principal.ownerUserId, state: "admitted", at: admitted.admittedAt });
        }
        this.dependencies.observeAgentLaunchStage?.("daemon_admit", "ok", performance.now() - t0);
        return { type: "machine_command_admission_acked", requestId: reqId, controlId, leaseUntil: requiredString(result.leaseUntil, "leaseUntil") };
      } catch (error) { this.dependencies.observeAgentLaunchStage?.("daemon_admit", "error", performance.now() - t0); throw error; }
    }

    assertMachineRegistryCausality(session, message);
    if (route.route === "error") throw new RuntimeClientOperationError(route.errorCode as "machine_report_unsupported" | "machine_quota_probe_stale");

    const action = route.action as "unregister" | "complete" | "report";
    const leaseKey = requestId ? machineLeaseKey(session, requestId) : undefined;
    const relayLease = action === "complete" && leaseKey ? this.activeLeases.get(leaseKey) ?? messageRelayLease(message) : undefined;
    const machineControlInput = sessionCommand(session, action, message, relayLease);
    if (message.type === "machine_run_snapshot" && message.registryConnectionEpoch !== undefined && message.registrySequence !== undefined) {
      machineControlInput.commandId = await causalSnapshotCommandId(session, message);
      if (message.snapshotComplete === true) delete machineControlInput.replayable;
    }
    const result = await this.dependencies.daemonCommand(machineControlInput);
    if (message.type === "machine_quota_probe_result" || result.registrationQuotaChanged === true) {
      await this.dependencies.quotaChanged?.({ ownerUserId: session.principal.ownerUserId, machineId: session.principal.machineId });
    }
    if ((message.type === "machine_harness_action_result" || message.type === "machine_run_snapshot") && result.reused !== true) {
      this.probeChangedHarnesses(session.principal, result);
    }
    if (message.type === "machine_text_task_result") {
      const key = machineLeaseKey(session, message.requestId);
      this.activeLeases.delete(key);
      const reply: MachineDaemonCommandCompletionAcked = { type: "machine_command_completion_acked", requestId: message.requestId, controlId: message.requestId };
      const applied = this.applyTextTask(session, message, key);
      if (sendDeferredCompletion && this.dependencies.keepAlive) { this.dependencies.keepAlive(applied.then(() => sendDeferredCompletion(reply))); return; }
      await applied;
      return reply;
    }
    if (message.type === "machine_spawn_result" && message.launchId && message.channelId) {
      const t0 = performance.now();
      try {
        const errEnc = shieldJson(message.error ?? "");
        const update = unshieldValue(
          JSON.parse(buildSpawnLaunchUpdateJson(
            message.launchId, message.channelId, session.principal.ownerUserId, message.ok,
            message.spawnedAt ?? "", new Date().toISOString(), JSON.parse(errEnc.json) as string, isRecoverableLaunchFailure(message.error),
          )) as Parameters<typeof updateAgentLaunch>[1],
          errEnc.shielded,
        );
        await this.dependencies.launchUpdate(update);
        this.dependencies.observeAgentLaunchStage?.("daemon_spawn", "ok", performance.now() - t0);
      } catch (error) { this.dependencies.observeAgentLaunchStage?.("daemon_spawn", "error", performance.now() - t0); throw error; }
    }

    const runId = "runId" in message && typeof message.runId === "string" ? message.runId : undefined;
    const messageChannelId = "channelId" in message && typeof message.channelId === "string" ? message.channelId : undefined;
    const runLifecycleChannelId = optionalString(result.runLifecycleChannelId) ?? messageChannelId ?? (runId ? this.activeRunChannels.get(runId) : undefined);
    const postAction = planRunLifecyclePostActionMbt(
      result.runTerminalReportRecorded === true, Boolean(runLifecycleChannelId), Boolean(runId), route.isRunLifecycleReplica,
      message.type, typeof result.runLifecycleStopPurpose === "string" ? result.runLifecycleStopPurpose : "",
    );
    if (postAction === "wake_terminal") {
      if (runLifecycleChannelId) await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["runTerminal", "reborn"]);
      if (runId) this.activeRunChannels.delete(runId);
    } else if (postAction !== "none" && runLifecycleChannelId && runId) {
      const lifecycleResult = await this.dependencies.runLifecycleReport({
        ...sessionCommand(session, "report", message),
        commandId: runtimeCommandId("machine-run-lifecycle", `${message.type}:${runId}:${requestId ?? "report"}${result.reused === true ? `:completion-reconcile:${session.connectionEpoch}` : ""}`),
        channelId: runLifecycleChannelId, runLifecycleReplica: true,
        ...(postAction === "replica_reborn" ? { runLifecycleStopPurpose: "reborn-predecessor" } : {}),
      });
      if (postAction === "replica_reborn") await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["reborn"]);
      else if (postAction === "replica_reg_stop") await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["registrationStop"])?.catch(() => undefined);
      this.closeCommittedTerminalInstances(lifecycleResult);
      if (postAction !== "replica_only") this.activeRunChannels.delete(runId);
    }
    if (message.type === "machine_run_snapshot") {
      if (message.snapshotComplete === true) this.fanOutSnapshot(session, message, requestId, result);
      else await this.reconcileSnapshotChannels(session, message, requestId, result);
    }
    if (action === "complete" && leaseKey) this.activeLeases.delete(leaseKey);

    const ack = JSON.parse(planPostExecuteAckJson(
      message.type, action, requestId ?? "", runId ?? "", messageChannelId ?? "",
      message.type === "machine_run_snapshot" && message.snapshotComplete === true,
      typeof result.requestNoticeMessageId === "string" ? result.requestNoticeMessageId : "",
    )) as { kind: "none" } | { kind: "error"; error: string } | { kind: "reply"; reply: MachineDaemonServerMessage };
    if (ack.kind === "error") throw new Error(ack.error);
    return ack.kind === "reply" ? ack.reply : undefined;
  }

  private applyTextTask(session: Readonly<MachineDaemonRuntimeSession>, message: MachineDaemonTextTaskResultReport, key: string): Promise<void> {
    const apply = this.dependencies.textTaskAnswered;
    if (!apply) return Promise.resolve();
    const running = this.applyingTextTasks.get(key);
    if (running) return running;
    const taskKind = channelAboutRequest(message.requestId) ? "channel-about"
      : memoryOrganizerRequest(message.requestId) ? "memory-organizer"
      : spaceDreamRequest(message.requestId) ? "space-dream"
      : pageBriefingRequest(message.requestId) ? "page-briefing" : "page-summary";
    const timer = setTimeout(() => reportError(
      new Error(`xMatrix text task result application exceeded its budget: ${taskKind} · ${ORDERED_SOCKET_OPERATION_BUDGET_MS} ms`),
      { operation: "machine.text-task.apply-budget" },
    ), ORDERED_SOCKET_OPERATION_BUDGET_MS);
    const applied = Promise.resolve().then(() => apply({
      requestId: message.requestId, result: message.result, ownerUserId: session.principal.ownerUserId, machineId: session.principal.machineId,
    })).catch((error: unknown) => { captureServerErrorDiagnostic("machine.text-task.apply", error, { taskKind }); })
      .finally(() => { clearTimeout(timer); this.applyingTextTasks.delete(key); });
    this.applyingTextTasks.set(key, applied);
    return applied;
  }

  private closeCommittedTerminalInstances(result: Record<string, unknown>): void {
    const check = JSON.parse(validateTerminalInstanceIdsJson(JSON.stringify(result))) as { ok: false; error: string } | { ok: true; ids: string[] };
    if (!check.ok) throw new Error(check.error);
    for (const id of check.ids) this.dependencies.terminateInstance?.(id);
  }

  private fanOutSnapshot(
    session: Readonly<MachineDaemonRuntimeSession>,
    message: Extract<ExecutableMessage, { type: "machine_run_snapshot" }>,
    requestId: string | undefined,
    result: Record<string, unknown>,
  ): void {
    const work = () => this.reconcileSnapshotChannels(session, message, requestId, result);
    const key = machineDaemonRouteKey(session.principal);
    const waiting = this.snapshotFanouts.get(key);
    if (waiting) { waiting.next = work; return; }
    const lane: { next?: () => Promise<void> } = { next: work };
    this.snapshotFanouts.set(key, lane);
    const drain = (async () => {
      while (lane.next) {
        const run = lane.next; lane.next = undefined;
        await run().catch((e: unknown) => console.warn("Machine Daemon snapshot reconciliation failed", {
          machineId: session.principal.machineId, error: e instanceof Error ? e.message : String(e),
        }));
      }
      this.snapshotFanouts.delete(key);
    })();
    this.dependencies.keepAlive?.(drain);
  }

  private async reconcileSnapshotChannels(
    session: Readonly<MachineDaemonRuntimeSession>,
    message: Extract<ExecutableMessage, { type: "machine_run_snapshot" }>,
    requestId: string | undefined,
    result: Record<string, unknown>,
  ): Promise<void> {
    const hasCausal = message.registryConnectionEpoch !== undefined && message.registrySequence !== undefined;
    const plan = JSON.parse(planSnapshotChannelsJson(
      JSON.stringify(result), [...this.activeRunChannels.values()], message.snapshotComplete === true,
      hasCausal, message.registryConnectionEpoch ?? 0, message.registrySequence ?? 0, requestId ?? "", crypto.randomUUID(),
    )) as { channels: string[]; snapshotIdentity: string };
    const retired = new Set<string>();
    for (const channelId of plan.channels) {
      const lifecycleResult = await this.dependencies.runLifecycleReport({
        ...sessionCommand(session, "report", message),
        commandId: runtimeCommandId("machine-run-snapshot", `${channelId}:${plan.snapshotIdentity}`),
        channelId, runLifecycleReplica: true,
      });
      if (Array.isArray(lifecycleResult.changedRunIds)) for (const id of lifecycleResult.changedRunIds) if (typeof id === "string") retired.add(id);
      this.closeCommittedTerminalInstances(lifecycleResult);
    }
    for (const id of retired) this.activeRunChannels.delete(id);
  }

  async disconnected(session: Readonly<MachineDaemonRuntimeSession>): Promise<void> { await this.dependencies.daemonCommand(sessionCommand(session, "unregister")); }
  async confirmOnline(session: Readonly<MachineDaemonRuntimeSession>): Promise<void> { await this.dependencies.daemonCommand(sessionCommand(session, "confirm-online")); }
  connected(session: Readonly<MachineDaemonRuntimeSession>, deliver: (m: MachineDaemonServerMessage) => Promise<void>): Promise<void> {
    return this.deliverPendingOnce(session, deliver).then(() => undefined);
  }

  async deliverPendingOnce(session: Readonly<MachineDaemonRuntimeSession>, deliver: (m: MachineDaemonServerMessage) => Promise<void>): Promise<number> {
    const commands = await this.claimCommands(session);
    if (commands.length > 5) throw new Error("PostgreSQL returned an oversized Machine Daemon claim");
    let delivered = 0;
    for (const command of commands) {
      try { await deliver(command); delivered += 1; }
      catch (error) { for (const pending of commands.slice(delivered)) await this.releaseClaimedCommand(session, pending); throw error; }
    }
    return delivered;
  }

  claimPending(session: Readonly<MachineDaemonRuntimeSession>, deliver: (m: MachineDaemonServerMessage) => Promise<void>): Promise<number> {
    return this.deliverPendingOnce(session, deliver);
  }

  recordDeliveredCommands(session: Readonly<MachineDaemonRuntimeSession>, commands: readonly MachineDaemonServerMessage[]): void {
    for (const command of commands) {
      const requestId = "requestId" in command && typeof command.requestId === "string" ? command.requestId : undefined;
      if (requestId) { const rl = messageRelayLease(command); if (rl) this.activeLeases.set(machineLeaseKey(session, requestId), rl); }
      if ("runId" in command && typeof command.runId === "string" && "channelId" in command && typeof command.channelId === "string") {
        this.activeRunChannels.set(command.runId, command.channelId);
      }
    }
  }

  private async renewCommandLease(
    session: Readonly<MachineDaemonRuntimeSession>,
    message: Extract<MachineDaemonClientMessage, { type: "machine_command_lease_renew" | "machine_command_admitted" }>,
  ) {
    const controlId = requiredString(message.controlId, "controlId");
    const requestId = requiredString(message.requestId, "requestId");
    const relayLease = messageRelayLease(message);
    if (!relayLease) throw new RuntimeClientOperationError("machine_command_lease_evidence_required");
    const result = await this.dependencies.daemonCommand({ ...sessionCommand(session, "renew", message, relayLease), controlId, leaseMs: 60_000 });
    return { controlId, requestId, result };
  }

  async claimCommands(
    session: Readonly<MachineDaemonRuntimeSession>,
    commandTypes: readonly ("spawn" | "stop" | "cleanup" | "request_resolve" | "recover_reply" | "quota_probe" |
      "harness_action" | "worktree_action" | "text_task" | "sleep" | "log_excerpt" | "codex_voice")[] = ["spawn", "stop", "cleanup", "request_resolve"],
  ): Promise<readonly MachineDaemonServerMessage[]> {
    const t0 = performance.now();
    let result: Record<string, unknown>;
    try {
      result = await this.dependencies.daemonCommand({
        ...sessionCommand(session, "report"), commandId: runtimeCommandId("machine-claim"), action: "claim", eventType: undefined,
        commandTypes: computeEffectiveClaimCommandTypesMbt(commandTypes, session.capabilities), leaseMs: claimLeaseMsMbt(session.capabilities), payload: {},
      });
      this.dependencies.observeAgentLaunchStage?.("daemon_claim", "ok", performance.now() - t0);
    } catch (error) { this.dependencies.observeAgentLaunchStage?.("daemon_claim", "error", performance.now() - t0); throw error; }
    if (!Array.isArray(result.commands)) throw new Error("PostgreSQL response is missing commands");
    return enrichRawClaimedCommands({
      session, daemonId: optionalString(plainRecord(result.daemon)?.id),
      claimedEpoch: planPositiveIntOrFallbackMbt(result.connectionEpoch !== undefined, Number(result.connectionEpoch), session.connectionEpoch),
      rawCommands: result.commands, admitInlineSpawn: this.dependencies.admitInlineSpawn,
      onLeased: (requestId, relayLease, command) => {
        this.activeLeases.set(machineLeaseKey(session, requestId), relayLease);
        if ("runId" in command && typeof command.runId === "string" && "channelId" in command && typeof command.channelId === "string") {
          this.activeRunChannels.set(command.runId, command.channelId);
        }
      },
    });
  }

  private async releaseClaimedCommand(session: Readonly<MachineDaemonRuntimeSession>, command: MachineDaemonServerMessage): Promise<void> {
    const requestId = "requestId" in command && typeof command.requestId === "string" ? command.requestId : undefined;
    if (!requestId) return;
    const leaseKey = machineLeaseKey(session, requestId);
    const relayLease = this.activeLeases.get(leaseKey) ?? messageRelayLease(command);
    this.activeLeases.delete(leaseKey);
    if (!relayLease) return;
    try {
      await this.dependencies.daemonCommand({
        ...sessionCommand(session, "report"), commandId: runtimeCommandId("machine-release", requestId),
        action: "retry", controlId: requestId, eventType: undefined, payload: {}, relayLease, backoffMs: 0,
      });
    } catch (error) {
      if (supersededMachineDaemonConnection(error)) { console.warn("Machine Daemon lease release was fenced by a newer connection"); return; }
      console.error("Machine Daemon reverse delivery failed to release lease after send error", {
        ownerUserId: session.principal.ownerUserId, machineId: session.principal.machineId, hostId: session.principal.hostId,
        requestId, error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

async function causalSnapshotCommandId(session: Readonly<MachineDaemonRuntimeSession>, message: Extract<ExecutableMessage, { type: "machine_run_snapshot" }>): Promise<string> {
  const key = routeIdentityKeyMbt(session.principal.ownerUserId ?? "", session.principal.machineId ?? "", session.principal.hostId ?? "");
  return runtimeCommandId("machine-report-snapshot", await sha256Hex(`${key}\0${message.registryConnectionEpoch}\0${message.registrySequence}`));
}

function machineLeaseKey(session: Readonly<MachineDaemonRuntimeSession>, requestId: string): string {
  return machineLeaseKeyMbt(session.principal.ownerUserId ?? "", session.principal.machineId ?? "", session.principal.hostId ?? "", requestId);
}

function machineCommand(principal: MachineDaemonPrincipal, message: MachineDaemonConnectMessage, action: "connect" | "recover_connect"): Record<string, unknown> {
  const pEnc = shieldJson(principal); const mEnc = shieldJson(message); const cpEnc = shieldJson(machineDaemonCommandPrincipal(principal));
  return unshieldValue(
    JSON.parse(buildMachineConnectCommandJson(runtimeCommandId("machine-connect"), action, pEnc.json, cpEnc.json, mEnc.json)) as Record<string, unknown>,
    pEnc.shielded || mEnc.shielded || cpEnc.shielded,
  );
}

function sessionCommand(
  session: Readonly<MachineDaemonRuntimeSession>,
  action: "report" | "complete" | "unregister" | "renew" | "confirm-online" | "activation_begin" | "activation_prepare" | "activation_advance",
  message?: ExecutableMessage, relayLease?: MachineCommandLease,
): Record<string, unknown> {
  const requestId = message && "requestId" in message && typeof message.requestId === "string" ? message.requestId : undefined;
  const sEnc = shieldJson(session); const cpEnc = shieldJson(machineDaemonCommandPrincipal(session.principal));
  const mEnc = message ? shieldJson(message) : { json: "", shielded: false };
  const rlEnc = relayLease ? shieldJson(relayLease) : { json: "", shielded: false };
  const res = unshieldValue(
    JSON.parse(buildMachineSessionCommandJson(
      runtimeCommandId(`machine-${action}`, requestId), action, sEnc.json, cpEnc.json,
      Boolean(message), mEnc.json, Boolean(relayLease), rlEnc.json,
    )) as { ok: false; error: string } | { ok: true; command: Record<string, unknown> },
    sEnc.shielded || cpEnc.shielded || mEnc.shielded || rlEnc.shielded,
  );
  if (!res.ok) throw new Error(res.error);
  return res.command;
}

function parseActivationReceipt(value: Record<string, unknown>, requestId: string | undefined): Extract<MachineDaemonServerMessage, { type: "machine_activation_receipt" }> {
  const res = JSON.parse(parseActivationReceiptJson(JSON.stringify(value), requestId ?? "")) as
    | { ok: false; error: string } | { ok: true; receipt: Extract<MachineDaemonServerMessage, { type: "machine_activation_receipt" }> };
  if (!res.ok) throw new Error(res.error);
  return res.receipt;
}

function parseSerializedDaemon(value: Record<string, unknown>): SerializedMachineDaemon {
  const enc = shieldJson(value);
  const res = unshieldValue(JSON.parse(parseSerializedDaemonJson(enc.json)) as { ok: false; error: string } | { ok: true; daemon: SerializedMachineDaemon }, enc.shielded);
  if (!res.ok) throw new Error(res.error);
  return res.daemon;
}
