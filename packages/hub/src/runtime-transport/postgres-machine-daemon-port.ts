import { harnessRegistryForConnect } from "../harness-registry-delivery";
import { isAgentStatus, plainRecord, sha256Hex, type SerializedMachineDaemon, type TextTaskResult } from "@xmatrix/protocol";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { machineHostnameObservation } from "../machine-hostname-observation";
import {
  MACHINE_SPAWN_INLINE_AUTH_CAPABILITY,
  type MachineDaemonClientMessage,
  type MachineDaemonCommandCompletionAcked,
  type MachineDaemonConnectMessage,
  type MachineDaemonServerMessage,
  type MachineDaemonTextTaskResultReport,
} from "@xmatrix/protocol/connections/machine-daemon";
import {
  machineDaemonCommandPrincipal,
  verifyMachineDaemonCredential,
  type MachineDaemonPrincipal,
} from "../connections/machine-daemon/auth";
import type { Env } from "../types";
import { channelAboutAnswered, channelAboutRequest } from "../channel-about";
import { memoryOrganizerAnswered } from "../memory-organizer";
import { memoryOrganizerRequest } from "../memory-organizer-policy";
import { spaceDreamAnswered } from "../space-dream";
import { spaceDreamRequest } from "../space-dream-policy";
import {
  machineDaemonRouteKey,
  type MachineDaemonAuthorityPrincipal,
  type MachineDaemonRuntimeSession,
  type MachineDaemonSocketBackend,
} from "./machine-daemon-port";
import { recordValue, runtimeCommandId } from "./runtime-messages";
import { recordAgentLaunchStage } from "../postgres-observability";
import { isRecoverableLaunchFailure } from "../live-run-admission";
import { wakeAgentLaunchCoordinator } from "../agent-launch-coordinator-wake";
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
import {
  admitInlineSpawnForEnv,
  enrichRawClaimedCommands,
  messageRelayLease,
  optionalString,
  requiredString,
  type InlineSpawnAdmitter,
  type MachineCommandLease,
} from "./machine-daemon-claimed-commands";
import { MACHINE_CAPABILITY_SPECS, MACHINE_RESULT_CAPABILITY, observeLaunchStage } from "./postgres-port-shared";
import { isNonNegativeSafeInt, isPositiveSafeInt, omitUndefined, runBackgroundSafe } from "./relay-socket-port-shared";

type ExecutableMessage = Exclude<
  MachineDaemonClientMessage,
  MachineDaemonConnectMessage | { type: "ping" } | { type: "refresh_auth" }
>;

const COMPLETION_EVENTS = new Set([
  "machine_spawn_result", "machine_stop_result", "machine_request_resolve_result",
  "machine_worktree_cleanup_result", "machine_recover_reply_result", "machine_quota_probe_result",
  "machine_harness_action_result", "machine_worktree_action_result", "machine_text_task_result",
  "machine_sleep_result", "machine_log_excerpt_result", "machine_codex_voice_result",
]);
const RUN_LIFECYCLE_REPLICA_TYPES = new Set<string>(["machine_spawn_result", "machine_run_exited", "machine_stop_result"]);
const PRIVATE_AUDIT_FIELDS = new Set(["token", "userCode", "verificationUriComplete", "secretGrantId", "sdpOffer", "sdpAnswer"]);
const ACTIVATION_ACTION_BY_TYPE: Record<string, "activation_begin" | "activation_prepare" | "activation_advance"> = {
  machine_activation_begin: "activation_begin",
  machine_activation_prepare: "activation_prepare",
  machine_activation_advance: "activation_advance",
};

function textTaskKind(requestId: string): string {
  if (channelAboutRequest(requestId)) return "channel-about";
  if (memoryOrganizerRequest(requestId)) return "memory-organizer";
  if (spaceDreamRequest(requestId)) return "space-dream";
  if (pageBriefingRequest(requestId)) return "page-briefing";
  return "page-summary";
}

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

/** Machine Daemon composition whose durable effects are PostgreSQL commands on the owner's Machine and its Runs. */
export class PostgresMachineDaemonPort implements MachineDaemonSocketBackend {
  private readonly activeLeases = new Map<string, MachineCommandLease>();
  private readonly applyingTextTasks = new Map<string, Promise<void>>();
  private readonly activeRunChannels = new Map<string, string>();
  private readonly snapshotFanouts = new Map<string, { next?: () => Promise<void> }>();

  static fromEnv(input: {
    env: Env;
    terminateInstance?: (instanceId: string) => void;
    quotaChanged?: PostgresMachineDaemonPortDependencies["quotaChanged"];
    runtimeSelf?: { cellName(): string; fetch(request: Request): Promise<Response> };
    keepAlive?: (task: Promise<unknown>) => void;
  }): PostgresMachineDaemonPort {
    const { env } = input;
    const textTaskHandlers: Record<string, (task: { requestId: string; result: TextTaskResult; ownerUserId: string; machineId?: string }) => Promise<void>> = {
      "channel-about": (task) => channelAboutAnswered(env, task, input.runtimeSelf
        ? { runtimeSelf: { cellName: input.runtimeSelf.cellName(), fetch: (req) => input.runtimeSelf!.fetch(req) } }
        : {}),
      "memory-organizer": (task) => memoryOrganizerAnswered(env, task),
      "space-dream": (task) => spaceDreamAnswered(env, task),
      "page-briefing": (task) => pageBriefingAnswered(env, task),
      "page-summary": (task) => pageSummaryAnswered(env, task),
    };
    return new PostgresMachineDaemonPort(omitUndefined({
      authenticate: (token: string) => verifyMachineDaemonCredential(token, env),
      daemonCommand: (command: Record<string, unknown>) => machineDaemonCommand(env, command),
      runLifecycleReport: (report: Record<string, unknown>) => machineRunLifecycleReport(env, report),
      launchUpdate: (update: Parameters<typeof updateAgentLaunch>[1]) => updateAgentLaunch(env, update),
      machineConnected: (route: { ownerUserId: string; machineId: string }) => Promise.all([
        wakeMachineChannels(env, route),
        wakeInstancesAwaitingMachine(env, route),
        verifyWaitedQuotaOnMachine(env, route),
      ]),
      harnessSignedIn: ({ ownerUserId, machineId, harness, readAfter }: { ownerUserId: string; machineId: string; harness: string; readAfter: string }) =>
        verifyRegistrationQuota(env, { registrations: [{ ownerUserId, machineId, harness }], readAfter }),
      textTaskAnswered: (task: { requestId: string; result: TextTaskResult; ownerUserId: string; machineId?: string }) =>
        textTaskHandlers[textTaskKind(task.requestId)]!(task),
      terminateInstance: input.terminateInstance,
      quotaChanged: input.quotaChanged,
      observeAgentLaunchStage: (stage: string, outcome: "ok" | "error", durationMs: number) => recordAgentLaunchStage({ env, stage, outcome, durationMs }),
      wakeCoordinator: (channelId: string, work: readonly ScheduledStep[]) => wakeAgentLaunchCoordinator(env, channelId, work),
      admitInlineSpawn: (admitInput: Parameters<InlineSpawnAdmitter>[0]) => admitInlineSpawnForEnv(env, admitInput),
      keepAlive: input.keepAlive,
    }));
  }

  constructor(private readonly dependencies: PostgresMachineDaemonPortDependencies) {}

  async authenticate(message: MachineDaemonConnectMessage, admit?: (ownerUserId: string) => void) {
    const authenticated = await this.dependencies.authenticate(message.token);
    if (message.machineId !== authenticated.machineId) {
      throw new Error("Machine Daemon credential does not match the Machine");
    }
    admit?.(authenticated.ownerUserId);
    const principal = { ...authenticated, ...machineHostnameObservation(message) };
    const result = await this.dependencies.daemonCommand(
      machineCommand(principal, message, message.activation ? "recover_connect" : "connect"),
    );
    const activation = plainRecord(result.activation);
    this.machineOnline(principal);
    if (result.registrationQuotaChanged === true) {
      runBackgroundSafe(
        this.dependencies.keepAlive,
        this.dependencies.quotaChanged?.({ ownerUserId: principal.ownerUserId, machineId: principal.machineId }),
        "Connect quota change notify failed",
      );
    }
    this.probeChangedHarnesses(principal, result);
    return {
      principal,
      connected: {
        type: "machine_daemon_connected" as const,
        daemon: serializedDaemon(recordValue(result.daemon, "daemon")),
        connectionEpoch: requiredPositiveInteger(result.connectionEpoch, "connectionEpoch"),
        ...(activation ? { activation: activationReceipt(activation, message.requestId) } : {}),
        ...harnessRegistryForConnect(message),
      },
    };
  }

  private machineOnline(route: { ownerUserId: string; machineId: string }): void {
    runBackgroundSafe(
      this.dependencies.keepAlive,
      this.dependencies.machineConnected?.({ ownerUserId: route.ownerUserId, machineId: route.machineId }),
      "Machine reconnect could not wake its Channels",
    );
  }

  private probeChangedHarnesses(route: { ownerUserId: string; machineId: string }, result: Record<string, unknown>): void {
    const harnesses = Array.isArray(result.registrationQuotaProbeHarnesses)
      ? result.registrationQuotaProbeHarnesses.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : (() => {
          const single = optionalString(result.registrationQuotaProbeHarness);
          return single ? [single] : [];
        })();
    if (!harnesses.length) return;
    const readAfter = optionalString(plainRecord(result.audit)?.at) ?? new Date().toISOString();
    for (const harness of new Set(harnesses)) {
      runBackgroundSafe(
        this.dependencies.keepAlive,
        this.dependencies.harnessSignedIn?.({ ownerUserId: route.ownerUserId, machineId: route.machineId, harness, readAfter }),
        "Post-sign-in quota probe could not be issued",
      );
    }
  }

  async refresh(token: string): Promise<MachineDaemonAuthorityPrincipal> {
    return this.dependencies.authenticate(token);
  }

  async execute(
    session: Readonly<MachineDaemonRuntimeSession>,
    message: ExecutableMessage,
    sendDeferredCompletion?: (reply: MachineDaemonCommandCompletionAcked) => Promise<void>,
  ): Promise<MachineDaemonServerMessage | undefined> {
    const activationAction = ACTIVATION_ACTION_BY_TYPE[message.type];
    if (activationAction) {
      const result = await this.dependencies.daemonCommand(sessionCommand(session, activationAction, message));
      if (message.type === "machine_activation_advance" && message.phase === "active_fenced") {
        this.machineOnline(session.principal);
      }
      return activationReceipt(recordValue(result.activation, "activation"), (message as { requestId?: string }).requestId);
    }
    if (message.type === "machine_command_lease_renew") {
      const { controlId, requestId, result } = await this.renewCommandLease(session, message);
      return { type: "machine_command_lease_renewed", requestId, controlId, leaseUntil: requiredString(result.leaseUntil, "leaseUntil") };
    }
    if (message.type === "machine_command_admitted") {
      return observeLaunchStage(this.dependencies.observeAgentLaunchStage, "daemon_admit", async () => {
        const { controlId, requestId, result } = await this.renewCommandLease(session, message);
        if (message.launchId && message.channelId) {
          await this.dependencies.launchUpdate({
            launchId: message.launchId,
            channelId: message.channelId,
            actorUserId: session.principal.ownerUserId,
            state: "admitted",
            at: message.admittedAt,
          });
        }
        return {
          type: "machine_command_admission_acked" as const,
          requestId,
          controlId,
          leaseUntil: requiredString(result.leaseUntil, "leaseUntil"),
        };
      });
    }

    assertMachineRegistryCausality(session, message);
    const requiredCapability = MACHINE_RESULT_CAPABILITY.get(message.type);
    if (requiredCapability) {
      if (!session.capabilities.includes(requiredCapability) ||
          (message.type === "machine_quota_probe_result" && message.probe?.requestId !== message.requestId)) {
        throw new RuntimeClientOperationError("machine_report_unsupported");
      }
      if (message.type === "machine_quota_probe_result" && message.probe?.connectionEpoch !== session.connectionEpoch) {
        throw new RuntimeClientOperationError("machine_quota_probe_stale");
      }
    }

    const action = message.type === "unregister" ? "unregister" : COMPLETION_EVENTS.has(message.type) ? "complete" : "report";
    const requestId = "requestId" in message && typeof message.requestId === "string" ? message.requestId : undefined;
    const leaseKey = requestId ? machineLeaseKey(session, requestId) : undefined;
    const relayLease = action === "complete" && leaseKey
      ? this.activeLeases.get(leaseKey) ?? messageRelayLease(message)
      : undefined;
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
      const reply: MachineDaemonCommandCompletionAcked = {
        type: "machine_command_completion_acked",
        requestId: message.requestId,
        controlId: message.requestId,
      };
      const applied = this.applyTextTask(session, message, key);
      if (sendDeferredCompletion && this.dependencies.keepAlive) {
        this.dependencies.keepAlive(applied.then(() => sendDeferredCompletion(reply)));
        return;
      }
      await applied;
      return reply;
    }
    if (message.type === "machine_spawn_result" && message.launchId && message.channelId) {
      await observeLaunchStage(this.dependencies.observeAgentLaunchStage, "daemon_spawn", () =>
        this.dependencies.launchUpdate({
          launchId: message.launchId!,
          channelId: message.channelId!,
          actorUserId: session.principal.ownerUserId,
          state: message.ok ? "spawned" : "failed",
          at: message.ok ? message.spawnedAt : new Date().toISOString(),
          ...(message.ok ? {} : {
            errorStage: "daemon_spawn",
            errorCode: "daemon_spawn_failed",
            errorMessage: message.error,
            retryable: isRecoverableLaunchFailure(message.error),
          }),
        }));
    }

    const runId = "runId" in message && typeof message.runId === "string" ? message.runId : undefined;
    const messageChannelId = "channelId" in message && typeof message.channelId === "string" ? message.channelId : undefined;
    const runLifecycleChannelId = optionalString(result.runLifecycleChannelId) ?? messageChannelId ??
      (runId ? this.activeRunChannels.get(runId) : undefined);
    if (result.runTerminalReportRecorded === true) {
      if (runLifecycleChannelId) await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["runTerminal", "reborn"]);
      if (runId) this.activeRunChannels.delete(runId);
    } else if (runLifecycleChannelId && runId && RUN_LIFECYCLE_REPLICA_TYPES.has(message.type)) {
      const lifecycleResult = await this.dependencies.runLifecycleReport({
        ...sessionCommand(session, "report", message),
        commandId: runtimeCommandId(
          "machine-run-lifecycle",
          `${message.type}:${runId}:${requestId ?? "report"}${result.reused === true ? `:completion-reconcile:${session.connectionEpoch}` : ""}`,
        ),
        channelId: runLifecycleChannelId,
        runLifecycleReplica: true,
        ...(result.runLifecycleStopPurpose === "reborn-predecessor" ? { runLifecycleStopPurpose: "reborn-predecessor" } : {}),
      });
      if (message.type === "machine_stop_result") {
        if (result.runLifecycleStopPurpose === "reborn-predecessor") {
          await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["reborn"]);
        } else {
          await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["registrationStop"])?.catch(() => undefined);
        }
      }
      this.closeCommittedTerminalInstances(lifecycleResult);
      if (message.type === "machine_run_exited" || message.type === "machine_stop_result") {
        this.activeRunChannels.delete(runId);
      }
    }
    if (message.type === "machine_run_snapshot") {
      if (message.snapshotComplete === true) this.fanOutSnapshot(session, message, requestId, result);
      else await this.reconcileSnapshotChannels(session, message, requestId, result);
    }
    if (action === "complete" && leaseKey) this.activeLeases.delete(leaseKey);
    if (message.type === "machine_request_notice") {
      return {
        type: "machine_request_notice_accepted",
        requestId: message.requestId,
        channelId: message.channelId,
        messageId: requiredString(result.requestNoticeMessageId, "requestNoticeMessageId"),
      };
    }
    if (action === "complete" && requestId) {
      return { type: "machine_command_completion_acked", requestId, controlId: requestId };
    }
    if (message.type === "machine_run_exited" && requestId && runId) {
      return { type: "machine_run_report_acked", requestId, runId };
    }
    if (message.type === "machine_run_snapshot" && message.snapshotComplete !== true) {
      return { type: "machine_run_snapshot_acked" };
    }
    return message.type === "unregister" ? { type: "unregistered", requestId: message.requestId } : undefined;
  }

  private applyTextTask(
    session: Readonly<MachineDaemonRuntimeSession>,
    message: MachineDaemonTextTaskResultReport,
    key: string,
  ): Promise<void> {
    const apply = this.dependencies.textTaskAnswered;
    if (!apply) return Promise.resolve();
    const running = this.applyingTextTasks.get(key);
    if (running) return running;
    const taskKind = textTaskKind(message.requestId);
    const timer = setTimeout(() => reportError(
      new Error(`xMatrix text task result application exceeded its budget: ${taskKind} · ${ORDERED_SOCKET_OPERATION_BUDGET_MS} ms`),
      { operation: "machine.text-task.apply-budget" },
    ), ORDERED_SOCKET_OPERATION_BUDGET_MS);
    const applied = Promise.resolve().then(() => apply({
      requestId: message.requestId,
      result: message.result,
      ownerUserId: session.principal.ownerUserId,
      machineId: session.principal.machineId,
    })).catch((error: unknown) => {
      captureServerErrorDiagnostic("machine.text-task.apply", error, { taskKind });
    }).finally(() => {
      clearTimeout(timer);
      this.applyingTextTasks.delete(key);
    });
    this.applyingTextTasks.set(key, applied);
    return applied;
  }

  private closeCommittedTerminalInstances(result: Record<string, unknown>): void {
    if (result.terminalInstanceIds === undefined) return;
    if (!Array.isArray(result.terminalInstanceIds) || result.terminalInstanceIds.length > 10_000 ||
        result.terminalInstanceIds.some((id) => typeof id !== "string" || !id || id.length > 300)) {
      throw new Error("Invalid authoritative terminal Instance list");
    }
    for (const id of result.terminalInstanceIds) this.dependencies.terminateInstance?.(id as string);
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
        const run = lane.next;
        lane.next = undefined;
        await run().catch((error: unknown) => console.warn("Machine Daemon snapshot reconciliation failed", {
          machineId: session.principal.machineId,
          error: error instanceof Error ? error.message : String(error),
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
    const persistedChannels = Array.isArray(result.runLifecycleChannelIds)
      ? result.runLifecycleChannelIds.filter((value): value is string => typeof value === "string")
      : [];
    const channels = new Set(message.snapshotComplete === true
      ? [...persistedChannels, ...this.activeRunChannels.values()]
      : persistedChannels);
    const snapshotIdentity = message.registryConnectionEpoch !== undefined && message.registrySequence !== undefined
      ? `${message.registryConnectionEpoch}:${message.registrySequence}`
      : requestId ?? crypto.randomUUID();
    const retiredRunIds = new Set<string>();
    for (const channelId of channels) {
      const lifecycleResult = await this.dependencies.runLifecycleReport({
        ...sessionCommand(session, "report", message),
        commandId: runtimeCommandId("machine-run-snapshot", `${channelId}:${snapshotIdentity}`),
        channelId,
        runLifecycleReplica: true,
      });
      if (Array.isArray(lifecycleResult.changedRunIds)) {
        for (const runId of lifecycleResult.changedRunIds) {
          if (typeof runId === "string") retiredRunIds.add(runId);
        }
      }
      this.closeCommittedTerminalInstances(lifecycleResult);
    }
    for (const retiredRunId of retiredRunIds) this.activeRunChannels.delete(retiredRunId);
  }

  async disconnected(session: Readonly<MachineDaemonRuntimeSession>): Promise<void> {
    await this.dependencies.daemonCommand(sessionCommand(session, "unregister"));
  }

  async confirmOnline(session: Readonly<MachineDaemonRuntimeSession>): Promise<void> {
    await this.dependencies.daemonCommand(sessionCommand(session, "confirm-online"));
  }

  connected(
    session: Readonly<MachineDaemonRuntimeSession>,
    deliver: (message: MachineDaemonServerMessage) => Promise<void>,
  ): Promise<void> {
    return this.deliverPendingOnce(session, deliver).then(() => undefined);
  }

  async deliverPendingOnce(
    session: Readonly<MachineDaemonRuntimeSession>,
    deliver: (message: MachineDaemonServerMessage) => Promise<void>,
  ): Promise<number> {
    const commands = await this.claimCommands(session);
    if (commands.length > 5) throw new Error("PostgreSQL returned an oversized Machine Daemon claim");
    let delivered = 0;
    for (const command of commands) {
      try {
        await deliver(command);
        delivered += 1;
      } catch (error) {
        for (const pending of commands.slice(delivered)) {
          await this.releaseClaimedCommand(session, pending);
        }
        throw error;
      }
    }
    return delivered;
  }

  claimPending(
    session: Readonly<MachineDaemonRuntimeSession>,
    deliver: (message: MachineDaemonServerMessage) => Promise<void>,
  ): Promise<number> {
    return this.deliverPendingOnce(session, deliver);
  }

  private trackLeasedCommand(
    session: Readonly<MachineDaemonRuntimeSession>,
    requestId: string | undefined,
    relayLease: MachineCommandLease | undefined,
    command: MachineDaemonServerMessage,
  ): void {
    if (requestId && relayLease) this.activeLeases.set(machineLeaseKey(session, requestId), relayLease);
    const runId = strProp(command, "runId");
    const channelId = strProp(command, "channelId");
    if (runId && channelId) this.activeRunChannels.set(runId, channelId);
  }

  recordDeliveredCommands(
    session: Readonly<MachineDaemonRuntimeSession>,
    commands: readonly MachineDaemonServerMessage[],
  ): void {
    for (const command of commands) {
      const requestId = strProp(command, "requestId");
      this.trackLeasedCommand(session, requestId, requestId ? messageRelayLease(command) : undefined, command);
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
    const result = await this.dependencies.daemonCommand({
      ...sessionCommand(session, "renew", message, relayLease),
      controlId,
      leaseMs: 60_000,
    });
    return { controlId, requestId, result };
  }

  async claimCommands(
    session: Readonly<MachineDaemonRuntimeSession>,
    commandTypes: readonly ("spawn" | "stop" | "cleanup" | "request_resolve" | "recover_reply" | "quota_probe" |
      "harness_action" | "worktree_action" | "text_task" | "sleep" | "log_excerpt" | "codex_voice")[] = [
      "spawn", "stop", "cleanup", "request_resolve",
    ],
  ): Promise<readonly MachineDaemonServerMessage[]> {
    const gatedMap = new Map<string, string>(MACHINE_CAPABILITY_SPECS.map((spec) => [spec.claimType, spec.capability]));
    const effectiveCommandTypes = [
      ...commandTypes.filter((type) => !gatedMap.has(type) || session.capabilities.includes(gatedMap.get(type)!)),
      ...(session.capabilities.includes("reply_recovery_v1") && !commandTypes.includes("recover_reply") ? ["recover_reply"] : []),
      ...MACHINE_CAPABILITY_SPECS
        .filter((spec) => session.capabilities.includes(spec.capability) && !commandTypes.includes(spec.claimType))
        .map((spec) => spec.claimType),
    ];
    const result = await observeLaunchStage(this.dependencies.observeAgentLaunchStage, "daemon_claim", () =>
      this.dependencies.daemonCommand({
        ...sessionCommand(session, "report"),
        commandId: runtimeCommandId("machine-claim"),
        action: "claim",
        eventType: undefined,
        commandTypes: effectiveCommandTypes,
        leaseMs: claimLeaseMs(session.capabilities),
        payload: {},
      }));
    if (!Array.isArray(result.commands)) throw new Error("PostgreSQL response is missing commands");
    const rawEpoch = Number(result.connectionEpoch);
    return enrichRawClaimedCommands({
      session,
      daemonId: optionalString(plainRecord(result.daemon)?.id),
      claimedEpoch: isPositiveSafeInt(rawEpoch) ? rawEpoch : session.connectionEpoch,
      rawCommands: result.commands,
      admitInlineSpawn: this.dependencies.admitInlineSpawn,
      onLeased: (requestId, relayLease, command) => this.trackLeasedCommand(session, requestId, relayLease, command),
    });
  }

  private async releaseClaimedCommand(
    session: Readonly<MachineDaemonRuntimeSession>,
    command: MachineDaemonServerMessage,
  ): Promise<void> {
    const requestId = "requestId" in command && typeof command.requestId === "string" ? command.requestId : undefined;
    if (!requestId) return;
    const leaseKey = machineLeaseKey(session, requestId);
    const relayLease = this.activeLeases.get(leaseKey) ?? messageRelayLease(command);
    this.activeLeases.delete(leaseKey);
    if (!relayLease) return;
    try {
      await this.dependencies.daemonCommand({
        ...sessionCommand(session, "report"),
        commandId: runtimeCommandId("machine-release", requestId),
        action: "retry",
        controlId: requestId,
        eventType: undefined,
        payload: {},
        relayLease,
        backoffMs: 0,
      });
    } catch (error) {
      if (supersededMachineDaemonConnection(error)) {
        console.warn("Machine Daemon lease release was fenced by a newer connection");
        return;
      }
      console.error("Machine Daemon reverse delivery failed to release lease after send error", {
        ownerUserId: session.principal.ownerUserId,
        machineId: session.principal.machineId,
        hostId: session.principal.hostId,
        requestId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

function routeIdentityKey(session: Readonly<MachineDaemonRuntimeSession>): string {
  return JSON.stringify([session.principal.ownerUserId, session.principal.machineId, session.principal.hostId]);
}

async function causalSnapshotCommandId(
  session: Readonly<MachineDaemonRuntimeSession>,
  message: Extract<ExecutableMessage, { type: "machine_run_snapshot" }>,
): Promise<string> {
  const material = `${routeIdentityKey(session)}\0${message.registryConnectionEpoch}\0${message.registrySequence}`;
  return runtimeCommandId("machine-report-snapshot", await sha256Hex(material));
}

function claimLeaseMs(capabilities: readonly string[]): number {
  return capabilities.includes(MACHINE_SPAWN_INLINE_AUTH_CAPABILITY)
    ? 60_000
    : capabilities.includes("machine_command_admission_ack_v1") ? 10_000 : 30_000;
}

function machineLeaseKey(session: Readonly<MachineDaemonRuntimeSession>, requestId: string): string {
  return `${routeIdentityKey(session)}\0${requestId}`;
}

function strProp(value: unknown, key: string): string | undefined {
  const field = (value as Record<string, unknown> | undefined)?.[key];
  return typeof field === "string" ? field : undefined;
}

function machineCommandBase(
  principal: MachineDaemonPrincipal,
  extra: {
    commandId: string;
    action: string;
    displayName: string;
    capabilities: readonly string[];
    metadata: Readonly<Record<string, unknown>>;
    payload: Record<string, unknown>;
  } & Record<string, unknown>,
): Record<string, unknown> {
  return {
    ownerUserId: principal.ownerUserId,
    ownerEmail: principal.ownerEmail,
    machineId: principal.machineId,
    hostId: principal.hostId,
    hostName: principal.hostName,
    principal: machineDaemonCommandPrincipal(principal),
    ...extra,
  };
}

function machineCommand(
  principal: MachineDaemonPrincipal,
  message: MachineDaemonConnectMessage,
  action: "connect" | "recover_connect",
): Record<string, unknown> {
  return machineCommandBase(principal, {
    commandId: runtimeCommandId("machine-connect"),
    action,
    hostname: message.hostname,
    displayName: message.displayName,
    capabilities: message.capabilities || [],
    metadata: message.machineMetadata || {},
    payload: { type: "machine_daemon_connect", requestId: message.requestId },
    activation: message.activation,
  });
}

function sessionCommand(
  session: Readonly<MachineDaemonRuntimeSession>,
  action: "report" | "complete" | "unregister" | "renew" | "confirm-online" | "activation_begin" | "activation_prepare" | "activation_advance",
  message?: ExecutableMessage,
  relayLease?: MachineCommandLease,
): Record<string, unknown> {
  const requestId = strProp(message, "requestId");
  if (action === "complete" && !requestId) {
    throw new Error("A leased Machine Daemon command result requires requestId");
  }
  const payload = message
    ? Object.fromEntries(Object.entries(message as unknown as Record<string, unknown>).filter(([f]) => !PRIVATE_AUDIT_FIELDS.has(f)))
    : {};
  return machineCommandBase(session.principal, {
    commandId: runtimeCommandId(`machine-${action}`, requestId),
    ...(requestId === undefined ? { replayable: false } : {}),
    action,
    ...(action === "complete" ? { controlId: requestId, success: payload.ok !== false, relayLease } : {}),
    ...(action === "renew" ? { relayLease } : {}),
    eventType: action === "renew" ? undefined : message?.type,
    connectionEpoch: session.connectionEpoch,
    displayName: session.displayName,
    capabilities: session.capabilities,
    metadata: session.machineMetadata,
    payload,
  });
}

function activationReceipt(
  value: Record<string, unknown>,
  requestId: string | undefined,
): Extract<MachineDaemonServerMessage, { type: "machine_activation_receipt" }> {
  const phase = requiredString(value.phase, "activation.phase");
  if (!["recovering", "activation_prepared", "active_fenced", "active", "stable_granted", "aborted"].includes(phase)) {
    throw new Error("PostgreSQL returned an invalid activation phase");
  }
  return omitUndefined({
    type: "machine_activation_receipt" as const,
    requestId: requiredString(requestId, "requestId"),
    transactionId: requiredString(value.transactionId, "activation.transactionId"),
    artifactSha256: requiredString(value.artifactSha256, "activation.artifactSha256"),
    connectionEpoch: requiredPositiveInteger(value.connectionEpoch, "activation.connectionEpoch"),
    phase: phase as "recovering" | "activation_prepared" | "active_fenced" | "active" | "stable_granted" | "aborted",
    receiptId: requiredString(value.receiptId, "activation.receiptId"),
    runSetDigest: optionalString(value.runSetDigest),
    expectedRunIds: optionalStringArray(value.expectedRunIds, "activation.expectedRunIds"),
    preparedReceiptId: optionalString(value.preparedReceiptId),
    activeFencedReceiptId: optionalString(value.activeFencedReceiptId),
    activeReceiptId: optionalString(value.activeReceiptId),
  });
}

function serializedDaemon(value: Record<string, unknown>): SerializedMachineDaemon {
  const status = requiredString(value.status, "daemon.status");
  if (!isAgentStatus(status)) throw new Error("PostgreSQL returned an invalid daemon.status");
  const lastSeenAt = requiredString(value.lastSeenAt, "daemon.lastSeenAt");
  const machineId = optionalString(value.machineId);
  const hostId = optionalString(value.hostId);
  const hostName = optionalString(value.hostName);
  const hostname = optionalString(value.hostname);
  return omitUndefined({
    id: requiredString(value.id, "daemon.id"),
    userId: requiredString(value.userId, "daemon.userId"),
    email: requiredString(value.email, "daemon.email"),
    name: requiredString(value.name, "daemon.name"),
    status: status as SerializedMachineDaemon["status"],
    metadata: omitUndefined({ ...plainRecord(value.metadata), machineId, hostId, hostName, hostname }),
    connectedAt: optionalString(value.firstSeenAt) || lastSeenAt,
    lastSeenAt,
    machineId,
    hostId,
    hostName,
    hostname,
    activeRuns: isNonNegativeSafeInt(value.activeRuns) ? value.activeRuns : undefined,
  });
}

function requiredPositiveInteger(value: unknown, field: string): number {
  const number = Number(value);
  if (!isPositiveSafeInt(number)) throw new Error(`PostgreSQL returned invalid ${field}`);
  return number;
}

function optionalStringArray(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 1_000) throw new Error(`PostgreSQL returned invalid ${field}`);
  const strings = value.map((item) => requiredString(item, field));
  if (new Set(strings).size !== strings.length) throw new Error(`PostgreSQL returned duplicate ${field}`);
  return strings;
}
