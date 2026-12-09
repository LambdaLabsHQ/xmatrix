import { harnessRegistryForConnect } from "../harness-registry-delivery";
import { plainRecord } from "@xmatrix/protocol";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { machineHostnameObservation } from "../machine-hostname-observation";
import {
  MACHINE_SPAWN_INLINE_AUTH_CAPABILITY,
  type MachineDaemonClientMessage,
  type MachineDaemonCommandCompletionAcked,
  type MachineDaemonTextTaskResultReport,
  type MachineDaemonConnectMessage,
  type MachineDaemonServerMessage,
} from "@xmatrix/protocol/connections/machine-daemon";
import type { SerializedMachineDaemon } from "@xmatrix/protocol";
import { isAgentStatus, MACHINE_CODEX_VOICE_CAPABILITY, MACHINE_HARNESS_ACTION_CAPABILITY, MACHINE_LOG_EXCERPT_CAPABILITY, MACHINE_SLEEP_CAPABILITY,
  MACHINE_TEXT_TASK_CAPABILITY,
  MACHINE_WORKTREE_ACTION_CAPABILITY,
  type TextTaskResult,
  sha256Hex } from "@xmatrix/protocol";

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
  type MachineDaemonSocketBackend,
  type MachineDaemonRuntimeSession,
} from "./machine-daemon-port";
import {
  recordValue,
  runtimeCommandId,
} from "./runtime-messages";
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

type ExecutableMessage = Exclude<
  MachineDaemonClientMessage,
  MachineDaemonConnectMessage | { type: "ping" } | { type: "refresh_auth" }
>;

const COMPLETION_EVENTS = new Set([
  "machine_spawn_result",
  "machine_stop_result",
  "machine_request_resolve_result",
  "machine_worktree_cleanup_result",
  "machine_recover_reply_result",
  "machine_quota_probe_result",
  "machine_harness_action_result",
  "machine_worktree_action_result",
  "machine_text_task_result",
  "machine_sleep_result",
  "machine_log_excerpt_result",
  "machine_codex_voice_result",
]);
// A completed command that names a Run still has a Channel route. Only these
// reports are Run lifecycle. A sleep or reply-recovery result is not: the
// lifecycle authority rejects it as invalid_machine_lifecycle, and the daemon
// never receives the completion it already committed.
const RUN_LIFECYCLE_REPLICA_TYPES = new Set<string>([
  "machine_spawn_result",
  "machine_run_exited",
  "machine_stop_result",
]);
const PRIVATE_AUDIT_FIELDS = new Set([
  "token",
  "userCode",
  "verificationUriComplete",
  "secretGrantId",
  "sdpOffer",
  "sdpAnswer",
]);

export interface PostgresMachineDaemonPortDependencies {
  authenticate(token: string): Promise<MachineDaemonPrincipal>;
  /** Applies one daemon control command to the owner's Machine. */
  daemonCommand(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Records one Run lifecycle event on its Space's shard. */
  runLifecycleReport(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Moves an Agent Launch along as the daemon admits or spawns it. */
  launchUpdate(input: Parameters<typeof updateAgentLaunch>[1]): Promise<unknown>;
  terminateInstance?(instanceId: string): void;
  observeAgentLaunchStage?(stage: string, outcome: "ok" | "error", durationMs: number): void;
  /**
   * Hand committed work to its Channel's coordinator before answering.
   * Best-effort: finalization and reborn also advance on the coordinator's alarm.
   */
  wakeCoordinator?(channelId: string, work: readonly ScheduledStep[]): Promise<void>;
  /** Retain work that outlives the frame that started it. */
  keepAlive?(task: Promise<unknown>): void;
  quotaChanged?(route: { ownerUserId: string; machineId: string }): Promise<void>;
  /** A Machine of `ownerUserId` answered a text task; whoever issued it decides what the answer is for. */
  textTaskAnswered?(task: { requestId: string; result: TextTaskResult; ownerUserId: string; machineId?: string }): Promise<void>;
  /** The daemon connected: wake the Channels whose work waits on this Machine. */
  machineConnected?(route: { ownerUserId: string; machineId: string }): Promise<unknown>;
  /** A harness completed sign-in on this Machine: probe its new account's quota now. */
  harnessSignedIn?(input: { ownerUserId: string; machineId: string; harness: string; readAfter: string }): Promise<unknown>;
  /**
   * Transient push-path spawn preflight for daemons advertising
   * `machine_spawn_inline_auth_v1`: authorizes the workspace + Run and
   * optionally pre-renders a bounded launch context. Returns undefined on
   * refusal or omission so the daemon falls back to HTTP `admit-authorize`.
   */
  admitInlineSpawn?: InlineSpawnAdmitter;
}

/** Machine Daemon composition whose durable effects are PostgreSQL commands on the owner's Machine and its Runs. */
export class PostgresMachineDaemonPort implements MachineDaemonSocketBackend {
  private readonly activeLeases = new Map<string, MachineCommandLease>();
  private readonly applyingTextTasks = new Map<string, Promise<void>>();
  private readonly activeRunChannels = new Map<string, string>();
  /** Per machine route: the snapshot fan-out waiting behind the one running. */
  private readonly snapshotFanouts = new Map<string, { next?: () => Promise<void> }>();

  static fromEnv(input: { env: Env; terminateInstance?: (instanceId: string) => void;
    quotaChanged?: PostgresMachineDaemonPortDependencies["quotaChanged"];
    runtimeSelf?: { cellName(): string; fetch(request: Request): Promise<Response> };
    keepAlive?: (task: Promise<unknown>) => void }): PostgresMachineDaemonPort {
    return new PostgresMachineDaemonPort({
      authenticate: (token) => verifyMachineDaemonCredential(token, input.env),
      daemonCommand: (command) => machineDaemonCommand(input.env, command),
      runLifecycleReport: (report) => machineRunLifecycleReport(input.env, report),
      launchUpdate: (update) => updateAgentLaunch(input.env, update),
      // Work queued for the machine moves, Instances a message could not wake while it was away wake,
      // and quota a refused summon waits on there is read again.
      machineConnected: (route) => Promise.all([wakeMachineChannels(input.env, route),
        wakeInstancesAwaitingMachine(input.env, route), verifyWaitedQuotaOnMachine(input.env, route)]),
      harnessSignedIn: ({ ownerUserId, machineId, harness, readAfter }) =>
        verifyRegistrationQuota(input.env, { registrations: [{ ownerUserId, machineId, harness }], readAfter }),
      textTaskAnswered: (task) => channelAboutRequest(task.requestId)
        ? channelAboutAnswered(input.env, task, input.runtimeSelf ? { runtimeSelf: {
          cellName: input.runtimeSelf.cellName(), fetch: request => input.runtimeSelf!.fetch(request),
        } } : {})
        : memoryOrganizerRequest(task.requestId)
          ? memoryOrganizerAnswered(input.env, task)
          : spaceDreamRequest(task.requestId)
            ? spaceDreamAnswered(input.env, task)
            : pageBriefingRequest(task.requestId)
              ? pageBriefingAnswered(input.env, task)
              : pageSummaryAnswered(input.env, task),
      terminateInstance: input.terminateInstance,
      quotaChanged: input.quotaChanged,
      observeAgentLaunchStage: (stage, outcome, durationMs) => recordAgentLaunchStage({
        env: input.env, stage, outcome, durationMs,
      }),
      wakeCoordinator: (channelId, work) => wakeAgentLaunchCoordinator(input.env, channelId, work),
      admitInlineSpawn: ({ session, command, daemonId, connectionEpoch, leaseUntil, includeLaunchContext }) =>
        admitInlineSpawnForEnv(input.env, { session, command, daemonId, connectionEpoch, leaseUntil, includeLaunchContext }),
      ...(input.keepAlive ? { keepAlive: input.keepAlive } : {}),
    });
  }

  constructor(private readonly dependencies: PostgresMachineDaemonPortDependencies) {}

  async authenticate(message: MachineDaemonConnectMessage, admit?: (ownerUserId: string) => void) {
    const authenticated = await this.dependencies.authenticate(message.token);
    if (message.machineId !== authenticated.machineId) {
      throw new Error("Machine Daemon credential does not match the Machine");
    }
    // A socket in a cell not its owner's is refused before the connect advances
    // the epoch or wakes what waited on the machine.
    admit?.(authenticated.ownerUserId);
    // A signed credential establishes identity. Connect reports the current,
    // mutable hostname, which may have changed since that credential was minted.
    const principal = { ...authenticated, ...machineHostnameObservation(message) };
    const result = await this.dependencies.daemonCommand(
      machineCommand(principal, message, message.activation ? "recover_connect" : "connect"),
    );
    const activation = result.activation && typeof result.activation === "object" &&
        !Array.isArray(result.activation)
      ? result.activation as Record<string, unknown>
      : undefined;
    // The connect is committed; waking its Channels must not delay or fail it.
    this.machineOnline(principal);
    if (result.registrationQuotaChanged === true) {
      const notified = this.dependencies.quotaChanged?.({
        ownerUserId: principal.ownerUserId,
        machineId: principal.machineId,
      })?.catch((error: unknown) => console.warn("Connect quota change notify failed", {
        errorCode: error instanceof Error ? error.name : "unknown",
      }));
      if (notified) this.dependencies.keepAlive?.(notified);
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

  /** The machine's daemon is online again: what waited on it moves. Neither delays nor fails the caller. */
  private machineOnline(route: { ownerUserId: string; machineId: string }) {
    const woken = this.dependencies.machineConnected?.({ ownerUserId: route.ownerUserId,
      machineId: route.machineId })?.catch((error: unknown) => console.warn(
      "Machine reconnect could not wake its Channels", { errorCode: error instanceof Error ? error.name : "unknown" }));
    if (woken) this.dependencies.keepAlive?.(woken);
  }

  /** A harness finished signing in or changed account: read its new account's quota now. Neither delays nor fails the completion. */
  private probeSignedInHarness(input: { ownerUserId: string; machineId: string; harness: string; readAfter: string }) {
    const probed = this.dependencies.harnessSignedIn?.(input)?.catch((error: unknown) => console.warn(
      "Post-sign-in quota probe could not be issued", { errorCode: error instanceof Error ? error.name : "unknown" }));
    if (probed) this.dependencies.keepAlive?.(probed);
  }

  private probeChangedHarnesses(
    route: { ownerUserId: string; machineId: string },
    result: Record<string, unknown>,
  ) {
    const harnesses = Array.isArray(result.registrationQuotaProbeHarnesses)
      ? result.registrationQuotaProbeHarnesses.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : (() => {
        const single = optionalString(result.registrationQuotaProbeHarness);
        return single ? [single] : [];
      })();
    if (!harnesses.length) return;
    const readAfter = optionalString(recordOrUndefined(result.audit)?.at) ?? new Date().toISOString();
    for (const harness of new Set(harnesses)) {
      this.probeSignedInHarness({
        ownerUserId: route.ownerUserId,
        machineId: route.machineId,
        harness,
        readAfter,
      });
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
    if (message.type === "machine_activation_begin" || message.type === "machine_activation_prepare" ||
        message.type === "machine_activation_advance") {
      const result = await this.dependencies.daemonCommand(sessionCommand(
        session,
        message.type === "machine_activation_begin" ? "activation_begin"
          : message.type === "machine_activation_prepare" ? "activation_prepare" : "activation_advance",
        message,
      ));
      // A recovering daemon's connect left it offline; this fence is where it comes online.
      if (message.type === "machine_activation_advance" && message.phase === "active_fenced") {
        this.machineOnline(session.principal);
      }
      return activationReceipt(recordValue(result.activation, "activation"), message.requestId);
    }
    if (message.type === "machine_command_lease_renew") {
      const { controlId, requestId, result } = await this.renewCommandLease(session, message);
      return {
        type: "machine_command_lease_renewed",
        requestId,
        controlId,
        leaseUntil: requiredString(result.leaseUntil, "leaseUntil"),
      };
    }
    if (message.type === "machine_command_admitted") {
      const admissionStarted = performance.now();
      try {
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
        this.dependencies.observeAgentLaunchStage?.("daemon_admit", "ok",
          performance.now() - admissionStarted);
        return { type: "machine_command_admission_acked", requestId, controlId,
          leaseUntil: requiredString(result.leaseUntil, "leaseUntil") };
      } catch (error) {
        this.dependencies.observeAgentLaunchStage?.("daemon_admit", "error",
          performance.now() - admissionStarted);
        throw error;
      }
    }
    assertMachineRegistryCausality(session, message);
    if (message.type === "machine_harness_action_result" &&
        !session.capabilities.includes(MACHINE_HARNESS_ACTION_CAPABILITY)) {
      throw new RuntimeClientOperationError("machine_report_unsupported");
    }
    if (message.type === "machine_text_task_result" && !session.capabilities.includes(MACHINE_TEXT_TASK_CAPABILITY)) {
      throw new RuntimeClientOperationError("machine_report_unsupported");
    }
    if (message.type === "machine_sleep_result" && !session.capabilities.includes(MACHINE_SLEEP_CAPABILITY)) {
      throw new RuntimeClientOperationError("machine_report_unsupported");
    }
    if (message.type === "machine_log_excerpt_result" && !session.capabilities.includes(MACHINE_LOG_EXCERPT_CAPABILITY)) {
      throw new RuntimeClientOperationError("machine_report_unsupported");
    }
    if (message.type === "machine_codex_voice_result" && !session.capabilities.includes(MACHINE_CODEX_VOICE_CAPABILITY)) {
      throw new RuntimeClientOperationError("machine_report_unsupported");
    }
    if (message.type === "machine_worktree_action_result" &&
        !session.capabilities.includes(MACHINE_WORKTREE_ACTION_CAPABILITY)) {
      throw new RuntimeClientOperationError("machine_report_unsupported");
    }
    if (message.type === "machine_quota_probe_result") {
      if (!session.capabilities.includes("machine_quota_probe_v2") || message.probe?.requestId !== message.requestId) {
        throw new RuntimeClientOperationError("machine_report_unsupported");
      }
      // A probe is bound to the connection that asked for it. One answered
      // after the daemon reconnected is the daemon's ordinary race, refused
      // without a Hub error; the refusal drops its kept result (XMATRIX-HUB-AX).
      if (message.probe?.connectionEpoch !== session.connectionEpoch) {
        throw new RuntimeClientOperationError("machine_quota_probe_stale");
      }
    }
    const action = message.type === "unregister"
      ? "unregister"
      : COMPLETION_EVENTS.has(message.type) ? "complete" : "report";
    const requestId = "requestId" in message && typeof message.requestId === "string"
      ? message.requestId
      : undefined;
    const leaseKey = requestId ? machineLeaseKey(session, requestId) : undefined;
    // Prefer in-memory lease from this Runtime process, but fall back to the
    // exact lease the host echoes. Hibernation clears activeLeases while the
    // reverse socket can rehydrate; without the echo, complete fails closed and
    // the intent stays leased until reap — push delivery looks "stuck".
    const relayLease = action === "complete" && leaseKey
      ? this.activeLeases.get(leaseKey) ?? messageRelayLease(message)
      : undefined;
    const machineControlInput = sessionCommand(session, action, message, relayLease);
    if (message.type === "machine_run_snapshot" && message.registryConnectionEpoch !== undefined &&
        message.registrySequence !== undefined) {
      machineControlInput.commandId = await causalSnapshotCommandId(session, message);
      // A full snapshot reconciles every Run, so it keeps its replay. A partial
      // one is sent once and never answered, so nothing asks for it again.
      if (message.snapshotComplete === true) delete machineControlInput.replayable;
    }
    const result = await this.dependencies.daemonCommand(machineControlInput);
    // A probe's readings, or a grant the machine reported gone (its reading
    // went with it): the owner's Agents are shown the pool as it is now.
    if (message.type === "machine_quota_probe_result" || result.registrationQuotaChanged === true) {
      await this.dependencies.quotaChanged?.({ ownerUserId: session.principal.ownerUserId, machineId: session.principal.machineId });
    }
    if (
      (message.type === "machine_harness_action_result" || message.type === "machine_run_snapshot")
      && result.reused !== true
    ) {
      this.probeChangedHarnesses(session.principal, result);
    }
    if (message.type === "machine_text_task_result") {
      const key = machineLeaseKey(session, message.requestId);
      this.activeLeases.delete(key);
      const reply: MachineDaemonCommandCompletionAcked = {
        type: "machine_command_completion_acked", requestId: message.requestId, controlId: message.requestId,
      };
      const applied = this.applyTextTask(session, message, key);
      if (sendDeferredCompletion && this.dependencies.keepAlive) {
        // A fallback may issue another command to this very socket. Once the
        // completion commits, let its claim run while the application waits.
        // Keep the ACK after application so a lost invocation remains replayable.
        this.dependencies.keepAlive(applied.then(() => sendDeferredCompletion(reply)));
        return;
      }
      await applied;
      return reply;
    }
    if (message.type === "machine_spawn_result" && message.launchId && message.channelId) {
      const spawnStarted = performance.now();
      try {
        await this.dependencies.launchUpdate({
          launchId: message.launchId,
          channelId: message.channelId,
          actorUserId: session.principal.ownerUserId,
          state: message.ok ? "spawned" : "failed",
          at: message.ok ? message.spawnedAt : new Date().toISOString(),
          ...(message.ok ? {} : {
            errorStage: "daemon_spawn",
            errorCode: "daemon_spawn_failed",
            errorMessage: message.error,
            retryable: isRecoverableLaunchFailure(message.error),
          }),
        });
        this.dependencies.observeAgentLaunchStage?.("daemon_spawn", "ok",
          performance.now() - spawnStarted);
      } catch (error) {
        this.dependencies.observeAgentLaunchStage?.("daemon_spawn", "error",
          performance.now() - spawnStarted);
        throw error;
      }
    }
    const runId = "runId" in message && typeof message.runId === "string"
      ? message.runId
      : undefined;
    const messageChannelId = "channelId" in message && typeof message.channelId === "string"
      ? message.channelId
      : undefined;
    const runLifecycleChannelId = optionalString(result.runLifecycleChannelId) ?? messageChannelId ??
      (runId ? this.activeRunChannels.get(runId) : undefined);
    // A committed terminal report is the Authority's to finalize: the
    // coordinator commits the Run lifecycle. The frame answers now instead of
    // holding this socket's order through those round trips.
    const terminalRecorded = result.runTerminalReportRecorded === true;
    if (terminalRecorded) {
      if (runLifecycleChannelId) await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["runTerminal", "reborn"]);
      if (runId) this.activeRunChannels.delete(runId);
    } else if (runLifecycleChannelId && runId && RUN_LIFECYCLE_REPLICA_TYPES.has(message.type)) {
      const lifecycleResult = await this.dependencies.runLifecycleReport({
        ...sessionCommand(session, "report", message),
        commandId: runtimeCommandId(
          "machine-run-lifecycle",
          `${message.type}:${runId}:${requestId ?? "report"}${result.reused === true
            ? `:completion-reconcile:${session.connectionEpoch}` : ""}`,
        ),
        channelId: runLifecycleChannelId,
        runLifecycleReplica: true,
        ...(result.runLifecycleStopPurpose === "reborn-predecessor"
          ? { runLifecycleStopPurpose: "reborn-predecessor" }
          : {}),
      });
      // The stopped predecessor unblocks its durable reborn successor.
      if (message.type === "machine_stop_result" && result.runLifecycleStopPurpose === "reborn-predecessor") {
        await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["reborn"]);
      } else if (message.type === "machine_stop_result") {
        // A host answered a stop: a registration stop parked on it can settle
        // now. Best effort — the parked stop is also re-checked on its own.
        await this.dependencies.wakeCoordinator?.(runLifecycleChannelId, ["registrationStop"])?.catch(() => undefined);
      }
      this.closeCommittedTerminalInstances(lifecycleResult);
      if (message.type === "machine_run_exited" || message.type === "machine_stop_result") {
        this.activeRunChannels.delete(runId);
      }
    }
    if (message.type === "machine_run_snapshot") {
      // A partial snapshot is one Run's progress: it reaches only its Runs'
      // Channels, never retires, and must not be superseded by a later one,
      // so it stays in this frame. A full snapshot fans out off the socket.
      if (message.snapshotComplete === true) this.fanOutSnapshot(session, message, requestId, result);
      else await this.reconcileSnapshotChannels(session, message, requestId, result);
    }
    if (action === "complete" && leaseKey) this.activeLeases.delete(leaseKey);
    if (message.type === "machine_request_notice") {
      const messageId = requiredString(
        result.requestNoticeMessageId,
        "requestNoticeMessageId",
      );
      return {
        type: "machine_request_notice_accepted",
        requestId: message.requestId,
        channelId: message.channelId,
        messageId,
      };
    }
    if (action === "complete" && requestId) {
      return {
        type: "machine_command_completion_acked",
        requestId,
        controlId: requestId,
      };
    }
    // Committed means answered: a report no Channel can finalize is acknowledged
    // too, or the daemon would resend it forever.
    if (message.type === "machine_run_exited" && requestId && runId) {
      return { type: "machine_run_report_acked", requestId, runId };
    }
    // A partial snapshot is the daemon's minute report: answered, it proves this
    // session too, so the daemon need not also probe it (each probe wakes us).
    if (message.type === "machine_run_snapshot" && message.snapshotComplete !== true) {
      return { type: "machine_run_snapshot_acked" };
    }
    return message.type === "unregister"
      ? { type: "unregistered", requestId: message.requestId }
      : undefined;
  }

  private applyTextTask(
    session: Readonly<MachineDaemonRuntimeSession>, message: MachineDaemonTextTaskResultReport, key: string,
  ): Promise<void> {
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
      requestId: message.requestId, result: message.result,
      ownerUserId: session.principal.ownerUserId, machineId: session.principal.machineId,
    })).catch((error: unknown) => {
      // The Machine completion already committed. Report application errors
      // with their original evidence while still acknowledging that completion.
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
        result.terminalInstanceIds.some(id => typeof id !== "string" || !id || id.length > 300)) {
      throw new Error("Invalid authoritative terminal Instance list");
    }
    for (const id of result.terminalInstanceIds) this.dependencies.terminateInstance?.(id as string);
  }

  /**
   * A complete snapshot reconciles every Channel with a live Run on this
   * machine, one Authority transaction each. Inside the frame that fan-out held
   * the daemon socket's order: with dozens of Channels and a snapshot every few
   * seconds while Runs start, spawn pushes, admissions and terminal reports
   * queued behind it for minutes. The frame now commits only the machine
   * report. The fan-out runs outside the socket's order, one at a time per
   * machine, and a newer snapshot replaces one still waiting. Order across
   * frames stays safe: each Channel's snapshot head accepts only a newer
   * registry sequence, and a snapshot never retires a Run its causal evidence
   * does not cover.
   */
  private fanOutSnapshot(session: Readonly<MachineDaemonRuntimeSession>,
    message: Extract<ExecutableMessage, { type: "machine_run_snapshot" }>, requestId: string | undefined,
    result: Record<string, unknown>): void {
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

  private async reconcileSnapshotChannels(session: Readonly<MachineDaemonRuntimeSession>,
    message: Extract<ExecutableMessage, { type: "machine_run_snapshot" }>, requestId: string | undefined,
    result: Record<string, unknown>): Promise<void> {
    const persistedChannels = Array.isArray(result.runLifecycleChannelIds)
      ? result.runLifecycleChannelIds.flatMap((value) => typeof value === "string" ? [value] : [])
      : [];
    const channels = new Set(message.snapshotComplete === true
      ? [...persistedChannels, ...this.activeRunChannels.values()]
      : persistedChannels);
    const snapshotIdentity = message.registryConnectionEpoch !== undefined &&
        message.registrySequence !== undefined
      ? `${message.registryConnectionEpoch}:${message.registrySequence}`
      : requestId ?? crypto.randomUUID();
    const retiredRunIds = new Set<string>();
    for (const channelId of channels) {
      const lifecycleResult = await this.dependencies.runLifecycleReport({
        ...sessionCommand(session, "report", message),
        commandId: runtimeCommandId(
          "machine-run-snapshot",
          `${channelId}:${snapshotIdentity}`,
        ),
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
    // A fresh authenticated connection receives one catch-up claim. New
    // commands are pushed by the issue-commit wake path; this callback must
    // never keep the Runtime Durable Object alive with a recurring timer.
    return this.deliverPendingOnce(session, deliver).then(() => undefined);
  }

  async deliverPendingOnce(
    session: Readonly<MachineDaemonRuntimeSession>,
    deliver: (message: MachineDaemonServerMessage) => Promise<void>,
  ): Promise<number> {
    const commands = await this.claimCommands(session);
    return this.deliverClaimedCommands(session, commands, deliver);
  }

  private async deliverClaimedCommands(
    session: Readonly<MachineDaemonRuntimeSession>,
    commands: readonly MachineDaemonServerMessage[],
    deliver: (message: MachineDaemonServerMessage) => Promise<void>,
  ): Promise<number> {
    if (commands.length > 5) throw new Error("PostgreSQL returned an oversized Machine Daemon claim");
    let delivered = 0;
    for (const command of commands) {
      try {
        await deliver(command);
        delivered += 1;
      } catch (error) {
        // Claim already advanced Authority to leased. If the reverse frame cannot be
        // written, release immediately so wake/re-connect/HTTP pull can reclaim
        // instead of waiting out the full lease window on a dead push path.
        // The whole batch was leased before its first send. Commands after
        // this one have not reached the socket either; release those too,
        // while preserving every lease whose frame was already written.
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

  recordDeliveredCommands(
    session: Readonly<MachineDaemonRuntimeSession>,
    commands: readonly MachineDaemonServerMessage[],
  ): void {
    for (const command of commands) {
      const requestId = "requestId" in command && typeof command.requestId === "string"
        ? command.requestId : undefined;
      if (requestId) {
        const relayLease = messageRelayLease(command);
        if (relayLease) this.activeLeases.set(machineLeaseKey(session, requestId), relayLease);
      }
      if ("runId" in command && typeof command.runId === "string" &&
          "channelId" in command && typeof command.channelId === "string") {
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
    const claimStarted = performance.now();
    let result: Record<string, unknown>;
    try {
      const gatedTypes: ReadonlyArray<readonly [string, string]> = [
        ["quota_probe", "machine_quota_probe_v2"],
        ["harness_action", MACHINE_HARNESS_ACTION_CAPABILITY],
        ["worktree_action", MACHINE_WORKTREE_ACTION_CAPABILITY],
        ["text_task", MACHINE_TEXT_TASK_CAPABILITY],
        ["sleep", MACHINE_SLEEP_CAPABILITY],
        ["log_excerpt", MACHINE_LOG_EXCERPT_CAPABILITY],
        ["codex_voice", MACHINE_CODEX_VOICE_CAPABILITY],
      ];
      const gatedMap = new Map(gatedTypes);
      const effectiveCommandTypes = [
        ...commandTypes.filter(type => !gatedMap.has(type) || session.capabilities.includes(gatedMap.get(type)!)),
        ...(session.capabilities.includes("reply_recovery_v1") && !commandTypes.includes("recover_reply") ? ["recover_reply"] : []),
        ...gatedTypes
          .filter(([type, cap]) => session.capabilities.includes(cap) && !commandTypes.includes(type as (typeof commandTypes)[number]))
          .map(([type]) => type),
      ];
      result = await this.dependencies.daemonCommand({
        ...sessionCommand(session, "report"),
        commandId: runtimeCommandId("machine-claim"),
        action: "claim",
        eventType: undefined,
        commandTypes: effectiveCommandTypes,
        // Reverse push is primary; lease covers in-flight host execution until
        // complete. Daemons using inline spawn admission skip the immediate
        // HTTP renew preflight, so they claim the full 60 s spawn window upfront.
        leaseMs: claimLeaseMs(session.capabilities),
        payload: {},
      });
      this.dependencies.observeAgentLaunchStage?.("daemon_claim", "ok", performance.now() - claimStarted);
    } catch (error) {
      this.dependencies.observeAgentLaunchStage?.("daemon_claim", "error",
        performance.now() - claimStarted);
      throw error;
    }
    if (!Array.isArray(result.commands)) {
      throw new Error("PostgreSQL response is missing commands");
    }
    return enrichRawClaimedCommands({
      session,
      daemonId: optionalString(recordOrUndefined(result.daemon)?.id),
      claimedEpoch: Number.isSafeInteger(Number(result.connectionEpoch)) && Number(result.connectionEpoch) >= 1
        ? Number(result.connectionEpoch)
        : session.connectionEpoch,
      rawCommands: result.commands,
      admitInlineSpawn: this.dependencies.admitInlineSpawn,
      onLeased: (requestId, relayLease, command) => {
        this.activeLeases.set(machineLeaseKey(session, requestId), relayLease);
        if ("runId" in command && typeof command.runId === "string" &&
            "channelId" in command && typeof command.channelId === "string") {
          this.activeRunChannels.set(command.runId, command.channelId);
        }
      },
    });
  }

  private async releaseClaimedCommand(
    session: Readonly<MachineDaemonRuntimeSession>,
    command: MachineDaemonServerMessage,
  ): Promise<void> {
    const requestId = "requestId" in command && typeof command.requestId === "string"
      ? command.requestId
      : undefined;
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
      // A replacement may have committed its epoch while this claim was in
      // flight. Its fence must stay intact; the old leases expire under the
      // existing bound, rather than turning normal replacement into a fault.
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
  return JSON.stringify([
    session.principal.ownerUserId,
    session.principal.machineId,
    session.principal.hostId,
  ]);
}

async function causalSnapshotCommandId(
  session: Readonly<MachineDaemonRuntimeSession>,
  message: Extract<ExecutableMessage, { type: "machine_run_snapshot" }>,
): Promise<string> {
  const material = `${routeIdentityKey(session)}\0${message.registryConnectionEpoch}\0${message.registrySequence}`;
  const identity = await sha256Hex(material);
  return runtimeCommandId("machine-report-snapshot", identity);
}

function claimLeaseMs(capabilities: readonly string[]): number {
  return capabilities.includes(MACHINE_SPAWN_INLINE_AUTH_CAPABILITY)
    ? 60_000
    : capabilities.includes("machine_command_admission_ack_v1") ? 10_000 : 30_000;
}

function machineLeaseKey(session: Readonly<MachineDaemonRuntimeSession>, requestId: string): string {
  return `${routeIdentityKey(session)}\0${requestId}`;
}

function machineCommand(
  principal: MachineDaemonPrincipal,
  message: MachineDaemonConnectMessage,
  action: "connect" | "recover_connect",
): Record<string, unknown> {
  return {
    commandId: runtimeCommandId("machine-connect"),
    action,
    ownerUserId: principal.ownerUserId,
    ownerEmail: principal.ownerEmail,
    machineId: principal.machineId,
    hostId: principal.hostId,
    hostName: principal.hostName,
    hostname: message.hostname,
    displayName: message.displayName,
    capabilities: message.capabilities || [],
    metadata: message.machineMetadata || {},
    payload: { type: "machine_daemon_connect", requestId: message.requestId },
    activation: message.activation,
    principal: machineDaemonCommandPrincipal(principal),
  };
}

function sessionCommand(
  session: Readonly<MachineDaemonRuntimeSession>,
  action: "report" | "complete" | "unregister" | "renew" | "confirm-online" | "activation_begin" | "activation_prepare" | "activation_advance",
  message?: ExecutableMessage,
  relayLease?: MachineCommandLease,
): Record<string, unknown> {
  const requestId = message && "requestId" in message && typeof message.requestId === "string"
    ? message.requestId
    : undefined;
  if (action === "complete" && !requestId) {
    throw new Error("A leased Machine Daemon command result requires requestId");
  }
  const payload = message ? redactAuditPayload(message) : {};
  return {
    commandId: runtimeCommandId(`machine-${action}`, requestId),
    // Without the daemon's request id no caller asks for this command's result
    // again; Authority decides what may then skip a replay.
    ...(requestId === undefined ? { replayable: false } : {}),
    action,
    ...(action === "complete" ? {
      controlId: requestId,
      success: payload.ok !== false,
      relayLease,
    } : {}),
    ...(action === "renew" ? { relayLease } : {}),
    eventType: action === "renew" ? undefined : message?.type,
    ownerUserId: session.principal.ownerUserId,
    ownerEmail: session.principal.ownerEmail,
    machineId: session.principal.machineId,
    hostId: session.principal.hostId,
    hostName: session.principal.hostName,
    connectionEpoch: session.connectionEpoch,
    displayName: session.displayName,
    capabilities: session.capabilities,
    metadata: session.machineMetadata,
    payload,
    principal: machineDaemonCommandPrincipal(session.principal),
  };
}

function activationReceipt(
  value: Record<string, unknown>,
  requestId: string | undefined,
): Extract<MachineDaemonServerMessage, { type: "machine_activation_receipt" }> {
  const phase = requiredString(value.phase, "activation.phase");
  const runSetDigest = optionalString(value.runSetDigest);
  const expectedRunIds = optionalStringArray(value.expectedRunIds, "activation.expectedRunIds");
  const preparedReceiptId = optionalString(value.preparedReceiptId);
  const activeFencedReceiptId = optionalString(value.activeFencedReceiptId);
  const activeReceiptId = optionalString(value.activeReceiptId);
  if (!["recovering", "activation_prepared", "active_fenced", "active", "stable_granted", "aborted"].includes(phase)) {
    throw new Error("PostgreSQL returned an invalid activation phase");
  }
  return {
    type: "machine_activation_receipt",
    requestId: requiredString(requestId, "requestId"),
    transactionId: requiredString(value.transactionId, "activation.transactionId"),
    artifactSha256: requiredString(value.artifactSha256, "activation.artifactSha256"),
    connectionEpoch: requiredPositiveInteger(value.connectionEpoch, "activation.connectionEpoch"),
    phase: phase as "recovering" | "activation_prepared" | "active_fenced" | "active" | "stable_granted" | "aborted",
    receiptId: requiredString(value.receiptId, "activation.receiptId"),
    ...(runSetDigest ? { runSetDigest } : {}),
    ...(expectedRunIds ? { expectedRunIds } : {}),
    ...(preparedReceiptId ? { preparedReceiptId } : {}),
    ...(activeFencedReceiptId ? { activeFencedReceiptId } : {}),
    ...(activeReceiptId ? { activeReceiptId } : {}),
  };
}

function redactAuditPayload(message: ExecutableMessage): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(message as unknown as Record<string, unknown>)
      .filter(([field]) => !PRIVATE_AUDIT_FIELDS.has(field)),
  );
}

function serializedDaemon(value: Record<string, unknown>): SerializedMachineDaemon {
  const id = requiredString(value.id, "daemon.id");
  const userId = requiredString(value.userId, "daemon.userId");
  const email = requiredString(value.email, "daemon.email");
  const name = requiredString(value.name, "daemon.name");
  const lastSeenAt = requiredString(value.lastSeenAt, "daemon.lastSeenAt");
  const status = requiredString(value.status, "daemon.status");
  if (!isAgentStatus(status)) {
    throw new Error("PostgreSQL returned an invalid daemon.status");
  }
  const machineId = optionalString(value.machineId);
  const hostId = optionalString(value.hostId);
  const hostName = optionalString(value.hostName);
  const hostname = optionalString(value.hostname);
  const activeRuns = typeof value.activeRuns === "number" && Number.isSafeInteger(value.activeRuns)
    && value.activeRuns >= 0 ? value.activeRuns : undefined;
  return {
    id,
    userId,
    email,
    name,
    status: status as SerializedMachineDaemon["status"],
    metadata: {
      ...recordOrEmpty(value.metadata),
      ...(machineId ? { machineId } : {}),
      ...(hostId ? { hostId } : {}),
      ...(hostName ? { hostName } : {}),
      ...(hostname ? { hostname } : {}),
    },
    connectedAt: optionalString(value.firstSeenAt) || lastSeenAt,
    lastSeenAt,
    machineId,
    hostId,
    hostName,
    hostname,
    ...(activeRuns !== undefined ? { activeRuns } : {}),
  };
}

function requiredPositiveInteger(value: unknown, field: string): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error(`PostgreSQL returned invalid ${field}`);
  }
  return number;
}

function optionalStringArray(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 1_000) {
    throw new Error(`PostgreSQL returned invalid ${field}`);
  }
  const strings = value.map((item) => requiredString(item, field));
  if (new Set(strings).size !== strings.length) {
    throw new Error(`PostgreSQL returned duplicate ${field}`);
  }
  return strings;
}

function recordOrEmpty(value: unknown): Record<string, unknown> {
  return plainRecord(value) ?? {};
}

function recordOrUndefined(value: unknown): Record<string, unknown> | undefined {
  return plainRecord(value);
}
