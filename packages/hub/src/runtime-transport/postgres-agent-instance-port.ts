import {
  abortLiveChannelBlockStream,
  closeLiveChannelBlockStream,
  deltaLiveChannelBlockStream,
  openLiveChannelBlockStream,
} from "../channel-block-session-sync";
import { containsRawSayMarker } from "../raw-say-marker";
import {
  createChannelCollaboratorReconcilePort,
  reconcileChannelCollaboratorAction,
} from "../channel-collaborators-reconcile";
import { recordRepeatedAgentProblem } from "../agent-problem-notice";
import {
  patchCommandResultControls,
  recordCommandResult,
  settleQuestionnaireInPlace,
} from "../command-result";
import { consumeActiveInstancePendingSwitch, holdRegistrationUsageLimit } from "../registration-launch-dispatch";
import { publishChannelInvocationsChanged } from "../channel-live-judgment";
import { reportAgentTurnRetry } from "../agent-turn-retry";
import { signedOutTurn, type SignedOutRefusal } from "../agent-signed-out-turn";
import { INSTANCE_IDLE_SLEEP_MS, presenceRests } from "../instance-idle-sleep";
import { wakeAgentLaunchCoordinator } from "../agent-launch-coordinator-wake";
import { reportPullRequestSubscriptionFailure, subscribeConversationToPullRequest } from "../github-pull-request-subscription";
import { RuntimeAuthorityOperationError, RuntimeClientOperationError } from "./runtime-operation-failure";
import { sanitizeRunLaunchContextWatermark } from "./agent-instance-hibernation";
import type { InstanceRecordCache } from "./instance-record-cache";
import {
  AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY,
  AGENT_INBOX_ACK_CAPABILITY,
  AGENT_JOIN_EDIT_CATCHUP_CAPABILITY,
  AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_RUNTIME_TURN_INTERRUPT,
  type AgentInstanceClientMessage,
  type AgentInstanceConnectMessage,
  type AgentInstanceServerMessage,
} from "@xmatrix/protocol/connections/agent-instance";
import { inboxDelivery, legacyInboxAck } from "./inbox-delivery";
import { acknowledgeAgentInboxWake, agentInboxFrame, listPendingAgentInboxWakes } from "../agent-inbox";
import {
  AGENT_SIGNED_OUT_LIFECYCLE_REASON,
  AGENT_TURN_FAILURE_LIFECYCLE_LAYER,
  AGENT_TURN_FAILURE_LIFECYCLE_REASON,
  AGENT_TURN_FAILURE_LIFECYCLE_STATUS,
  AGENT_USAGE_LIMIT_LIFECYCLE_REASON,
  BLOCK_STREAM_BODY_MAX_BYTES,
  BLOCK_STREAM_V1_CAPABILITY,
  CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_ACTIVITY_PROVENANCE,
  ChannelActivityInvalid,
  HARNESS_QUESTIONNAIRE_KIND,
  HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1,
  PAGE_ASSISTANT_OUTPUT_CAPABILITY,
  PAGE_COWRITE_INPUT_CAPABILITY,
  PAGE_COWRITE_OUTPUT_CAPABILITY,
  agentModelEntry,
  agentUsageLimitFromError,
  boundAgentTurnFailureDetail,
  callerMessageMetadata,
  channelActivityLine,
  isAccountBillingRefusalError,
  isAgentUsageLimitLifecycle,
  isHarnessCredentialRefusalError,
  isLiveAgentStatus,
  isScopedBillingRefusalError,
  normalizeAgentInstanceDurablePresentation,
  normalizeChannelActivity,
  normalizeNornCardPresentation,
  parseAgentBlockStreamAbort,
  parseAgentBlockStreamClose,
  parseAgentBlockStreamDelta,
  parseAgentBlockStreamOpen,
  parseInstanceRecord,
  repoSummonReference,
  safeAgentFailureDetail,
  sha256Hex,
  summonMentions,
  utf8ByteLength,
  type AgentInstanceDurablePresentation,
  type AgentRuntimeState,
  type BlockStreamMode,
  type BlockStreamPlacement,
  type HumanChannelBlockStateMessage,
  type LiveAgentStatus,
  type MessageSender,
  type NornRequestCardMetadata,
  type SerializedAgent,
} from "@xmatrix/protocol";
import { verifyAuthToken, type AgentRunPrincipal, type AuthUser } from "../auth";
import { relayRuntimeCellsForOwners } from "../relay-authority-locator";
import type { Env } from "../types";
import {
  AgentInstanceReconnectRequiredError,
  type AgentInstanceAuthorityAuthentication,
  type AgentInstanceAuthorityRunBinding,
  type AgentInstanceControlSwitchBinding,
  type AgentInstanceControlSwitchResult,
  type AgentInstanceRunPrincipal,
  type AgentInstanceRuntimeSession,
  type AgentInstanceSocketBackend,
} from "./agent-instance-port";
import { recordValue, runtimeCommandId, runtimeMessages, runtimeVersionedCommandId, type RuntimeMessages } from "./runtime-messages";
import { agentInstanceUnregisterIsTerminal } from "./agent-instance-unregister";
import { productAgentSystemNoticeSenderSnapshot } from "../product-agent-mention-authority-adapter";
import { LIVE_RUN_ROUTED_FIELDS, liveRunAdmissionMismatches, snapshotLiveRunFromProductGateway } from "../live-run-admission";
import {
  agentMessagePresentation,
  agentSummaryPresentation,
  initialAgentInstancePresentation,
  mergeAgentInstancePresentation,
  sanitizeAgentInstancePresentation,
  type AgentInstancePresentation,
} from "./agent-instance-presentation";
import { queryAgentInstanceRun, type AgentInstanceRuntime } from "./agent-instance-run-query";
import { agentInstancePresenceCommand } from "./agent-instance-presence-command";
import { recordAgentLaunchStage } from "../postgres-observability";
import { captureServerErrorDiagnostic } from "../server-error-diagnostic";
import { agentTurnFailureAppendCommand, shouldPersistAgentTurnFailureNotice } from "./agent-turn-failure-notice";
import { appendNoticeWithReplyFallback, stalledTurnNotice, type ActiveStalledTurnNotice } from "./agent-stalled-turn-notice";
import { usageLimitHandoffIds, usageLimitHandoffTarget } from "./agent-usage-limit-handoff";
import { recordInstancePresentation, runtimeRepository } from "../runtime-repository";
import { deliverQuotaWakes } from "../quota-waits";
import { offerUsageLimitRecovery, type UsageLimitRecovery } from "../agent-quota-retry";
import { openNornRequests, registerHarnessQuestionInNorn, withdrawHarnessQuestionInNorn } from "../norn-programs";
import {
  ControlError,
  DatabaseCircuitOpenError,
  readRunLaunchContextWatermark,
  type RegistrationUsageLimit,
  type RunLaunchContextWatermark,
} from "@xmatrix/db";
import { createPostgresAuthorityDatabase } from "../postgres-authority-fleet";
import { resolveHubHandshakeIdentity, type HubHandshakeIdentity } from "./hub-handshake-metadata";
import { buildHubHandshakeFields, verifyTokenOrClientError } from "./postgres-port-shared";
import {
  agentOptionalLabel,
  boundedMapSet,
  createPongFrame,
  isNonNegativeSafeInt,
  isPositiveSafeInt,
  isValidIsoDate,
  omitUndefined,
  trimNonEmpty,
} from "./relay-socket-port-shared";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<AgentInstanceClientMessage, { type: Type }>;
type PortMessage = Exclude<AgentInstanceClientMessage, AgentInstanceConnectMessage | Message<"ping"> | Message<"refresh_auth">>;
type HistoryMessage = Message<"join_channel"> | Message<"leave_channel"> | Message<"replay_channel_history"> | Message<"get_channel_history">;
type RuntimeSignalMessage = Exclude<
  PortMessage,
  | HistoryMessage | Message<"unregister"> | Message<"channel_message"> | Message<"channel_activity">
  | Message<"channel_message_ack"> | Message<"agent_inbox_ack"> | Message<"agent_turn_retry"> | Message<"harness_question_closed">
  | Message<"agent_parameter_control_result"> | Message<"agent_control_switch_applied">
  | Message<"block_stream_open"> | Message<"block_stream_delta"> | Message<"block_stream_close"> | Message<"block_stream_abort">
>;
type AuthorityOutput = AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined;

export const AGENT_INSTANCE_HUB_CAPABILITIES = [
  "channel_activity", "channel_activity_work", "channel_activity_work_diff", "channel_activity_work_progress",
  "block_evaluation_trace_v1", "agent_turn_retry", "agent_turn_retry_channel_message",
  "harness_question_closed", "agent_parameter_control_result", "agent_parameter_control_pending_v1", "switch_continuation",
  AGENT_INBOX_ACK_CAPABILITY,
  AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY, AGENT_JOIN_EDIT_CATCHUP_CAPABILITY,
  PAGE_ASSISTANT_OUTPUT_CAPABILITY, PAGE_COWRITE_OUTPUT_CAPABILITY, PAGE_COWRITE_INPUT_CAPABILITY,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1, HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  BLOCK_STREAM_V1_CAPABILITY,
] as const;

export const AGENT_DISCONNECT_STREAM_ABORT_GRACE_MS = 15_000;
const MAX_TRACKED_BLOCK_STREAM_REVS = 512;

interface TrackedAgentBlockStream {
  readonly channelId: string;
  readonly blockId: string;
  readonly mode: BlockStreamMode;
  readonly authorLabel: string;
  readonly placement?: BlockStreamPlacement;
  readonly from?: MessageSender;
  readonly since?: number;
  readonly baseBody?: string;
  readonly expectedEntityVersion?: number;
  readonly principal: {
    readonly kind: "agent";
    readonly id: string;
    readonly agentSpaceId?: string;
    readonly label: string;
    readonly actorSnapshot?: Record<string, unknown>;
  };
  streamedText: string;
  lastSeq: number;
  lastLiveRev: number;
  mirrorComplete: boolean;
}

export interface AgentChannelHistoryPort {
  readonly readDocumentWindows?: AgentInstanceSocketBackend["readDocumentWindows"];
  join(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"join_channel">): Promise<AuthorityOutput>;
  leave(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"leave_channel">): Promise<AuthorityOutput>;
  replay(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"replay_channel_history">): Promise<AuthorityOutput>;
  history(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"get_channel_history">): Promise<AuthorityOutput>;
}

export interface AgentInstanceRuntimeSignalsPort {
  publish(session: Readonly<AgentInstanceRuntimeSession>, message: RuntimeSignalMessage): Promise<AuthorityOutput>;
  awaitControlResult?(binding: AgentInstanceControlSwitchBinding, timeoutMs: number): Promise<AgentInstanceControlSwitchResult>;
  connected?(
    session: Readonly<AgentInstanceRuntimeSession>,
    deliver: (message: AgentInstanceServerMessage) => Promise<void>,
  ): void | Promise<void>;
  disconnected?(session: Readonly<AgentInstanceRuntimeSession>): void | Promise<void>;
}

export interface PostgresAgentInstancePortDependencies {
  authenticate(token: string): Promise<AuthUser>;
  messages: RuntimeMessages;
  runtime: AgentInstanceRuntime;
  history: AgentChannelHistoryPort;
  signals: AgentInstanceRuntimeSignalsPort;
  runtimeCells?(ownerUserId: string): readonly { fetch(request: Request): Promise<Response> }[];
  atomicInstanceConnect?: boolean;
  readLaunchWatermark?(input: { spaceId: string; runId: string }): Promise<RunLaunchContextWatermark | undefined>;
  runInBackground?(task: Promise<unknown>): void;
  pullRequestOpened?(input: Parameters<typeof subscribeConversationToPullRequest>[1]): Promise<unknown>;
  turnRetry?(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_turn_retry">): Promise<AuthorityOutput>;
  signedOutTurn?(session: Readonly<AgentInstanceRuntimeSession>): Promise<SignedOutRefusal | undefined>;
  recordSignedOutTurn?(session: Readonly<AgentInstanceRuntimeSession>): Promise<unknown>;
  settleQuestionnaire?(input: Parameters<typeof settleQuestionnaireInPlace>[1]): ReturnType<typeof settleQuestionnaireInPlace>;
  agentInbox?: {
    listPending(input: Parameters<typeof listPendingAgentInboxWakes>[1]): Promise<readonly {
      channelId: string; inboxId: string; wakeKind: string; body: string; createdAt: string;
      sourceBlockId: string | null; payload: Record<string, unknown>;
    }[]>;
    acknowledge(input: Parameters<typeof acknowledgeAgentInboxWake>[1]): Promise<boolean>;
  };
  recordCommandResult?(input: Parameters<typeof recordCommandResult>[1]): Promise<void>;
  registerHarnessQuestion?(input: Parameters<typeof registerHarnessQuestionInNorn>[1]): Promise<NornRequestCardMetadata | undefined>;
  withdrawHarnessQuestion?(input: Parameters<typeof withdrawHarnessQuestionInNorn>[1]): Promise<void>;
  observeAgentLaunchStage?(stage: string, outcome: "ok" | "error", durationMs: number): void;
  invocationsChanged?(channelId: string): Promise<void>;
  instanceRecords?: InstanceRecordCache;
  recordRepeat?(notice: Parameters<typeof recordRepeatedAgentProblem>[1]): Promise<boolean>;
  offerUsageLimitRetry?(input: UsageLimitRecovery): Promise<void>;
  handoffUsageLimitedInstance?(input: {
    channelId: string; actorUserId: string; requestId: string; target: string;
    ordinal: number; instanceId: string; sourceMessageId: string;
  }): Promise<void>;
  holdsNornRequest?(session: Readonly<AgentInstanceRuntimeSession>): Promise<boolean>;
  settleQueuedControlSwitch?(input: {
    session: Readonly<AgentInstanceRuntimeSession>;
    message: Message<"agent_control_switch_applied">;
  }): Promise<void>;
  blockStream?: {
    open(input: Parameters<typeof openLiveChannelBlockStream>[1]): ReturnType<typeof openLiveChannelBlockStream>;
    delta(input: Parameters<typeof deltaLiveChannelBlockStream>[1]): ReturnType<typeof deltaLiveChannelBlockStream>;
    close(input: Parameters<typeof closeLiveChannelBlockStream>[1]): ReturnType<typeof closeLiveChannelBlockStream>;
    abort(input: Parameters<typeof abortLiveChannelBlockStream>[1]): ReturnType<typeof abortLiveChannelBlockStream>;
  };
  hubIdentity?: HubHandshakeIdentity;
  disconnectStreamAbortGraceMs?: number;
}

export class PostgresAgentInstancePort implements AgentInstanceSocketBackend {
  static fromEnv(input: {
    env: Env;
    history: AgentChannelHistoryPort;
    signals: AgentInstanceRuntimeSignalsPort;
    scheduleBackground?: (task: Promise<unknown>) => void;
    runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> };
    runtime?: AgentInstanceRuntime;
    messages?: RuntimeMessages;
    agentInbox?: PostgresAgentInstancePortDependencies["agentInbox"];
    instanceRecords?: InstanceRecordCache;
  }): PostgresAgentInstancePort {
    const { env } = input;
    return new PostgresAgentInstancePort(omitUndefined({
      authenticate: (token: string) => verifyAuthToken(token, env),
      readLaunchWatermark: ({ spaceId, runId }: { spaceId: string; runId: string }) => readRunLaunchContextWatermark(
        createPostgresAuthorityDatabase(env, {
          applicationName: "xmatrix-launch-context-watermark-read",
          statementTimeoutMs: 3_000,
          transactionTimeoutMs: 5_000,
          lockTimeoutMs: 1_000,
        }),
        { requestId: `launch-watermark-read:${runId}`.slice(0, 200), spaceId, runId },
      ).catch(() => undefined),
      messages: input.messages ?? runtimeMessages(env, input.scheduleBackground, input.runtimeSelf),
      runtime: input.runtime ?? {
        getRun: ({ runId, ownerUserId }) => runtimeRepository(env).getRun({
          requestId: crypto.randomUUID(), runId, actorUserId: ownerUserId,
        }),
        transition: (command) => command.kind === "instance_presentation"
          ? recordInstancePresentation(env, omitUndefined({
            commandId: String(command.commandId),
            actorUserId: String(command.actorUserId),
            spaceId: String(command.spaceId),
            instanceId: String(command.instanceId),
            presentation: (command.presentation ?? null) as Record<string, unknown> | null,
            status: typeof command.status === "string" ? command.status : undefined,
            ordering: command.ordering as { expectedVersion: number; runId: string; presenceSequence: number } | undefined,
            observeQuota: typeof command.observeQuota === "boolean" ? command.observeQuota : undefined,
            at: String(command.at),
          })).then(({ quotaWaitsReadyFor, ...recorded }) => {
            if (quotaWaitsReadyFor) {
              input.scheduleBackground?.(deliverQuotaWakes(env, quotaWaitsReadyFor).catch((error: unknown) =>
                console.warn("Quota wait delivery after an Instance reading failed", {
                  error: error instanceof Error ? error.message : String(error),
                })));
            }
            return recorded;
          })
          : runtimeRepository(env).mutate(command),
        holdUsageLimit: (hold) => holdRegistrationUsageLimit(env, hold),
        markResting: async ({ runId, channelId, ownerUserId, resting }) => {
          const marked = await runtimeRepository(env).markRunResting({
            requestId: crypto.randomUUID(), actorUserId: ownerUserId, runId, channelId, resting, windowMs: INSTANCE_IDLE_SLEEP_MS,
          });
          if (marked.idleSleepAt) await wakeAgentLaunchCoordinator(env, channelId, ["idleSleep"]);
          return marked;
        },
      },
      turnRetry: (session, message) => reportAgentTurnRetry(env, session, message),
      recordRepeat: (notice) => recordRepeatedAgentProblem(env, notice),
      offerUsageLimitRetry: (recovery) => offerUsageLimitRecovery(env, recovery),
      handoffUsageLimitedInstance: async (handoff) => {
        await reconcileChannelCollaboratorAction({
          action: {
            kind: "handoff",
            target: handoff.target,
            ordinal: handoff.ordinal,
            instanceId: handoff.instanceId,
            to: { agent: "auto", ordinal: handoff.ordinal },
          },
          port: createChannelCollaboratorReconcilePort({
            env, channelId: handoff.channelId, actorUserId: handoff.actorUserId, requestId: handoff.requestId,
          }),
        });
      },
      holdsNornRequest: async (session) => (await openNornRequests(env, {
        channelId: session.run.channelId, runId: session.principal.runId, instanceId: session.run.instanceId,
      })).some((request) => request.held),
      signedOutTurn: (session) => signedOutTurn(env, {
        runId: session.principal.runId, channelId: session.run.channelId, ownerUserId: session.principal.ownerUserId,
      }),
      recordSignedOutTurn: (session) => runtimeRepository(env).recordRunSignedOutTurn({
        requestId: crypto.randomUUID(), runId: session.principal.runId,
        actorUserId: session.principal.ownerUserId, at: new Date().toISOString(),
      }),
      settleQuestionnaire: (settle) => settleQuestionnaireInPlace(env, settle),
      agentInbox: input.agentInbox ?? {
        listPending: (request) => listPendingAgentInboxWakes(env, request),
        acknowledge: (request) => acknowledgeAgentInboxWake(env, request),
      },
      recordCommandResult: (record) => recordCommandResult(env, record),
      registerHarnessQuestion: (reg) => registerHarnessQuestionInNorn(env, reg),
      withdrawHarnessQuestion: (wd) => withdrawHarnessQuestionInNorn(env, wd),
      settleQueuedControlSwitch: async ({ session, message }) => {
        const consumed = await consumeActiveInstancePendingSwitch(env, {
          commandId: `product:settle-pending-${message.kind}:${message.switchRequestId}`.slice(0, 200),
          channelId: session.run.channelId, instanceId: session.run.instanceId,
          switchRequestId: message.switchRequestId, kind: message.kind, selected: message.selected,
        });
        if (!consumed) return;
        await patchCommandResultControls(env, {
          channelId: session.run.channelId, messageId: consumed.sourceMessageId,
          settlement: omitUndefined({
            target: consumed.target, kind: consumed.kind, selected: consumed.selected,
            current: message.current ?? consumed.previousValue, error: message.error || undefined,
          }),
        });
      },
      history: input.history, signals: input.signals, atomicInstanceConnect: true,
      runInBackground: input.scheduleBackground, instanceRecords: input.instanceRecords,
      pullRequestOpened: (opened) => subscribeConversationToPullRequest(env, opened),
      observeAgentLaunchStage: (stage, outcome, durationMs) => recordAgentLaunchStage({ env, stage, outcome, durationMs }),
      invocationsChanged: (channelId) => publishChannelInvocationsChanged(env, channelId),
      blockStream: {
        open: (req) => openLiveChannelBlockStream(env, req), delta: (req) => deltaLiveChannelBlockStream(env, req),
        close: (req) => closeLiveChannelBlockStream(env, req), abort: (req) => abortLiveChannelBlockStream(env, req),
      },
      hubIdentity: resolveHubHandshakeIdentity(env),
      runtimeCells: env.RELAY_RUNTIME ? (ownerUserId: string) => relayRuntimeCellsForOwners(env, [ownerUserId]) : undefined,
    }));
  }

  private readonly restingByInstance = new Map<string, string>();
  private readonly persistedPresentationDigests = new Map<string, string>();
  private readonly activeStallNotices = new Map<string, ActiveStalledTurnNotice>();
  private machineReachable?: (session: Readonly<AgentInstanceRuntimeSession>) => boolean;
  private publishBlockState?: (frame: HumanChannelBlockStateMessage) => void;
  private forgetBlockState?: (channelId: string, blockId: string) => void;
  private readonly activeBlockStreams = new Map<string, Map<string, TrackedAgentBlockStream>>();
  private readonly lastBlockStreamLiveRev = new Map<string, number>();
  private readonly pendingDisconnectStreamAborts = new Map<string, { timer: ReturnType<typeof setTimeout>; resolve: () => void }>();

  readonly readDocumentWindows?: AgentInstanceSocketBackend["readDocumentWindows"];

  constructor(private readonly dependencies: PostgresAgentInstancePortDependencies) {
    this.readDocumentWindows = dependencies.history.readDocumentWindows;
    requireMethods(dependencies.history, ["join", "leave", "replay", "history"], "AgentChannelHistoryPort");
    requireMethods(dependencies.signals, ["publish"], "AgentInstanceRuntimeSignalsPort");
  }

  private async recordResting(
    session: Readonly<AgentInstanceRuntimeSession>,
    resting: boolean,
    runtimeUpdatedAt: number | undefined,
  ): Promise<void> {
    if (!this.dependencies.runtime.markResting) return;
    const key = `${session.run.runId}:${session.run.instanceId}`;
    const observed = `${resting}:${runtimeUpdatedAt ?? ""}`;
    if (this.restingByInstance.get(key) === observed) return;
    this.restingByInstance.set(key, observed);
    try {
      await this.dependencies.runtime.markResting({
        runId: session.run.runId,
        channelId: session.run.channelId,
        ownerUserId: session.principal.ownerUserId,
        resting,
      });
    } catch (error) {
      this.restingByInstance.delete(key);
      if (error instanceof ControlError && error.retryable === true) {
        console.warn("Run rest state could not be recorded", {
          runId: session.run.runId, code: error.code, errorClass: error.constructor.name,
        });
        return;
      }
      captureServerErrorDiagnostic("runtime.idle_sleep.record_resting", error, { runId: session.run.runId });
    }
  }

  awaitControlResult(
    binding: AgentInstanceControlSwitchBinding,
    timeoutMs: number,
  ): Promise<AgentInstanceControlSwitchResult> {
    const await_ = this.dependencies.signals.awaitControlResult;
    if (!await_) return Promise.reject(new Error("This Runtime signal composition cannot await control results"));
    return await_.call(this.dependencies.signals, binding, timeoutMs);
  }

  async authenticate(message: AgentInstanceConnectMessage, admit?: (ownerUserId: string) => void): Promise<AgentInstanceAuthorityAuthentication> {
    const binding = await this.authenticationBinding(message.token, message, undefined, admit);
    return {
      principal: binding.principal,
      run: binding.run,
      ...(binding.presentation ? { presentation: binding.presentation } : {}),
      connected: {
        type: "agent_instance_connected",
        agent: connectedAgent(binding.user, binding.principal, binding.run, message, binding.presentation),
        peers: [],
        ...buildHubHandshakeFields(this.dependencies.hubIdentity, AGENT_INSTANCE_HUB_CAPABILITIES),
      },
    };
  }

  async refresh(token: string, session: Readonly<AgentInstanceRuntimeSession>): Promise<AgentInstanceRunPrincipal> {
    return (await this.authenticationBinding(token, undefined, session)).principal;
  }

  async execute(session: Readonly<AgentInstanceRuntimeSession>, message: PortMessage): Promise<AuthorityOutput> {
    assertBoundChannel(session, message);
    switch (message.type) {
      case "join_channel": {
        const result = await this.dependencies.history.join(session, message);
        await this.emitHistoryMetrics(session, "join", message, result);
        return result;
      }
      case "leave_channel": return this.dependencies.history.leave(session, message);
      case "replay_channel_history": {
        const result = await this.dependencies.history.replay(session, message);
        await this.emitHistoryMetrics(session, "replay", message, result);
        return result;
      }
      case "get_channel_history": return this.dependencies.history.history(session, message);
      case "channel_message": return this.appendMessage(session, message);
      case "channel_activity": return this.appendActivity(session, message);
      case "block_stream_open": return this.handleBlockStreamOpen(session, message);
      case "block_stream_delta": return this.handleBlockStreamDelta(session, message);
      case "block_stream_close": return this.handleBlockStreamClose(session, message);
      case "block_stream_abort": return this.handleBlockStreamAbort(session, message);
      case "channel_message_ack": return this.acknowledgeMessage(session, message);
      case "agent_inbox_ack": return this.acknowledgeInboxWake(session, message);
      case "unregister": return this.unregister(session, message.requestId);
      case "event_publish":
        if (message.eventType === "llm_trace") return undefined;
        return this.dependencies.signals.publish(session, message);
      case "agent_turn_retry": {
        if (!this.dependencies.turnRetry) throw new Error("Hub retry authority is unavailable");
        const decision = await this.dependencies.turnRetry(session, message);
        if (message.action === "failed" && message.errorMessage && decision && "type" in decision &&
            decision.type === "agent_turn_retry_decision" && decision.action === "stop" && decision.reason === "ineligible") {
          const failure = turnFailureLifecycle(session.run.channelId, message.errorMessage);
          await this.dependencies.signals.publish(session, failure);
          await this.persistTurnFailureNotice(session, failure, await sha256Hex(`${message.operationId}\0${message.turnId}`));
        }
        return decision;
      }
      case "harness_question_closed": return this.withdrawQuestion(session, message);
      case "agent_parameter_control_result": return this.reportParameterControl(session, message);
      case "agent_control_switch_applied": return this.settleQueuedSwitch(session, message);
      case "agent_lifecycle": {
        const failure = classifiedTurnFailure(message);
        const published = await this.dependencies.signals.publish(session, failure);
        await this.persistTurnFailureNotice(
          session,
          failure,
          await sha256Hex(failure.requestId ?? `${failure.reason ?? ""}\0${failure.detail ?? ""}`),
        );
        return published;
      }
      case "presence_update": {
        const output = await this.dependencies.signals.publish(session, message);
        const presentation = mergeAgentInstancePresentation(session.presentation, message);
        const status = isLiveAgentStatus(message.status) ? message.status : session.run.instanceStatus;
        const incomingUsage = Object.prototype.hasOwnProperty.call(message, "usage") ? message.usage : undefined;
        const observeQuota = Boolean(incomingUsage && typeof incomingUsage === "object" && incomingUsage.quotaSource === "provider_api");
        await this.persistInstancePresentation(
          session,
          presentation,
          Object.prototype.hasOwnProperty.call(message, "models"),
          Object.prototype.hasOwnProperty.call(message, "parameters"),
          status,
          observeQuota,
        );
        const previousRuntimeState = session.presentation?.runtimeState;
        const nextRuntimeState = presentation?.runtimeState;
        const wasResting = presenceRests(session.run.instanceStatus, previousRuntimeState);
        const resting = presenceRests(status, nextRuntimeState);
        await this.recordResting(session, resting, nextRuntimeState?.updatedAtMillis);
        if (resting && !wasResting) await this.settleRunningEvaluationTraces(session);
        if (previousRuntimeState?.status === "running" && nextRuntimeState?.status !== "running" &&
            previousRuntimeState.issue?.kind !== "stalled") {
          this.activeStallNotices.delete(session.run.instanceId);
        }
        await this.noticeStalledTurn(session, previousRuntimeState, nextRuntimeState);
        return output;
      }
      default: return this.dependencies.signals.publish(session, message);
    }
  }

  private readRun(runId: string, ownerUserId: string) {
    return queryAgentInstanceRun(this.dependencies.runtime, { runId, ownerUserId });
  }

  private async persistInstancePresentation(
    session: Readonly<AgentInstanceRuntimeSession>,
    presentation: AgentInstancePresentation | undefined,
    catalogReported = false,
    parametersReported = false,
    status?: string,
    observeQuota = true,
  ): Promise<void> {
    if (!this.dependencies.atomicInstanceConnect) return;
    const instanceId = session.run.instanceId;
    const canonical = sanitizeAgentInstancePresentation(presentation);
    const offlineReason = this.machineReachable && !this.machineReachable(session) ? ("machine_offline" as const) : undefined;
    const snapshot: AgentInstanceDurablePresentation & { offlineReason?: "machine_offline" } = omitUndefined({
      ...normalizeAgentInstanceDurablePresentation(canonical),
      offlineReason,
    });
    if (parametersReported && snapshot.parameters === undefined) snapshot.parameters = [];
    if (!canonical?.models?.length || !canonical.modelsObservedAt) {
      snapshot.models = catalogReported ? [] : undefined;
      snapshot.modelsObservedAt = undefined;
    }
    const liveStatus = isLiveAgentStatus(status) ? status : undefined;
    const digest = JSON.stringify([liveStatus ?? null, snapshot]);
    if (this.persistedPresentationDigests.get(instanceId) === digest) return;
    const at = new Date().toISOString();
    const { connectionVersion, presenceSequence, runId } = session.run;
    const written = await this.dependencies.runtime.transition(omitUndefined({
      commandId: runtimeCommandId("agent-instance-presentation", `${instanceId}:${at}`),
      kind: "instance_presentation",
      actorUserId: session.principal.ownerUserId,
      spaceId: session.principal.spaceId,
      channelId: session.principal.channelId,
      instanceId,
      presentation: snapshot,
      status: liveStatus,
      ordering: connectionVersion !== undefined && presenceSequence !== undefined
        ? { expectedVersion: connectionVersion, runId, presenceSequence }
        : undefined,
      observeQuota: observeQuota ? undefined : false,
      at,
    }));
    if (written.recorded !== false) this.persistedPresentationDigests.set(instanceId, digest);
    if (written.record) this.dependencies.instanceRecords?.remember(parseInstanceRecord(written.record));
  }

  observeMachineReachability(reachable: (session: Readonly<AgentInstanceRuntimeSession>) => boolean): void {
    this.machineReachable = reachable;
  }

  observeBlockStatePublisher(
    publish: (frame: HumanChannelBlockStateMessage) => void,
    forget: (channelId: string, blockId: string) => void,
  ): void {
    this.publishBlockState = publish;
    this.forgetBlockState = forget;
  }

  async reproject(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    await this.persistInstancePresentation(session, session.presentation, false, false, session.run.instanceStatus, false);
  }

  private async teardownSession(session: Readonly<AgentInstanceRuntimeSession>, unregister: boolean): Promise<void> {
    this.persistedPresentationDigests.delete(session.run.instanceId);
    this.activeStallNotices.delete(session.run.instanceId);
    if (unregister) await this.releaseActiveBlockStreams(session.run.instanceId, "unregister");
    else await this.scheduleOrAbortBlockStreamsOnDisconnect(session.run.instanceId);
    await this.settleRunningEvaluationTraces(session);
    await this.dependencies.signals.disconnected?.(session);
  }

  async disconnected(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    await this.teardownSession(session, false);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await this.persistTransportOffline(session);
        return;
      } catch (error) {
        if (isExpectedTransportOfflineFenceError(error)) return;
        if (attempt === 0 && shouldRetryTransportOfflineError(error)) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          continue;
        }
        captureServerErrorDiagnostic("agent.transport_offline_persist", error, {
          instanceId: session.run.instanceId,
          connectionVersion: session.run.connectionVersion,
        });
        return;
      }
    }
  }

  private async persistTransportOffline(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    const expectedVersion = session.run.connectionVersion;
    if (expectedVersion === undefined) return;
    await this.dependencies.runtime.transition(agentInstancePresenceCommand({
      atomicInstanceConnect: false,
      commandId: runtimeVersionedCommandId("agent-transport-offline", session.run.instanceId, expectedVersion),
      principal: session.principal,
      instanceId: session.run.instanceId,
      expectedVersion,
      at: new Date().toISOString(),
      status: "offline",
    }));
  }

  async connected(
    session: Readonly<AgentInstanceRuntimeSession>,
    deliver: (message: AgentInstanceServerMessage) => Promise<void>,
  ): Promise<void> {
    this.persistedPresentationDigests.delete(session.run.instanceId);
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    await this.dependencies.signals.connected?.(session, deliver);
    if (!this.dependencies.agentInbox) return;
    try {
      for (let afterInboxId: string | undefined; ;) {
        const pending = await this.dependencies.agentInbox.listPending({
          spaceId: session.principal.spaceId, channelId: session.run.channelId, instanceId: session.run.instanceId,
          requestId: `agent-inbox-replay:${session.run.instanceId}`.slice(0, 200), limit: 100, afterInboxId,
        });
        for (const entry of pending) {
          if (entry.channelId !== session.run.channelId) continue;
          const frame = inboxDelivery(agentInboxFrame(entry), session.clientCapabilities, session);
          if (frame) await deliver(frame);
        }
        const tailId = pending.at(-1)?.inboxId;
        if (pending.length < 100 || tailId === afterInboxId) break;
        afterInboxId = tailId;
      }
    } catch (error) {
      console.warn("Agent Inbox pending wake replay on connect failed", {
        instanceId: session.run.instanceId, channelId: session.run.channelId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async authenticationBinding(
    token: string,
    connectMessage?: AgentInstanceConnectMessage,
    refreshSession?: Readonly<AgentInstanceRuntimeSession>,
    admit?: (ownerUserId: string) => void,
  ): Promise<{
    user: AuthUser;
    principal: AgentInstanceRunPrincipal;
    run: AgentInstanceAuthorityRunBinding;
    presentation?: AgentInstancePresentation;
  }> {
    const user = await verifyTokenOrClientError(this.dependencies.authenticate, token, "agent_run_credential_invalid");
    if (!user.agentRun) throw new RuntimeClientOperationError("agent_run_credential_required");
    const principal = runPrincipal(user.agentRun);
    admit?.(principal.ownerUserId);
    const value = recordValue((await this.readRun(principal.runId, principal.ownerUserId)).run, "run");
    const metadata = recordValue(value.metadata, "run.metadata");
    liveRunStatus(value.status);
    const wasStarting = value.status === "starting";
    const runCreatedAt = isValidIsoDate(value.createdAt) ? value.createdAt : undefined;
    const snapshotMismatch = liveRunAdmissionMismatches(snapshotLiveRunFromProductGateway(value), principal, LIVE_RUN_ROUTED_FIELDS)[0];
    if (snapshotMismatch) {
      throw new RuntimeClientOperationError("agent_run_binding_mismatch", {
        source: "authority_snapshot", field: snapshotMismatch as (typeof LIVE_RUN_ROUTED_FIELDS)[number],
      });
    }
    let instanceStatus = value.instanceStatus;
    if (refreshSession &&
        (refreshSession.run.connectionVersion === undefined ||
         value.instanceId !== refreshSession.run.instanceId ||
         Number(value.instanceVersion) !== refreshSession.run.connectionVersion)) {
      throw new AgentInstanceReconnectRequiredError("Agent Instance connection claim is missing or superseded; reconnect required");
    }
    let connectionVersion = refreshSession?.run.connectionVersion ?? (
      connectMessage ? requiredNonnegativeInteger(value.instanceVersion, "run.instanceVersion") : undefined
    );
    if (connectMessage && (this.dependencies.atomicInstanceConnect || instanceStatus === "offline") && trimNonEmpty(value.instanceId)) {
      const expectedVersion = requiredNonnegativeInteger(value.instanceVersion, "run.instanceVersion");
      const connectStarted = performance.now();
      try {
        const connected = await this.dependencies.runtime.transition(agentInstancePresenceCommand({
          atomicInstanceConnect: this.dependencies.atomicInstanceConnect === true,
          commandId: this.dependencies.atomicInstanceConnect
            ? runtimeCommandId("agent-connect", crypto.randomUUID())
            : runtimeVersionedCommandId("agent-presence", value.instanceId as string, expectedVersion),
          principal,
          instanceId: (value.instanceId as string).trim(),
          expectedVersion,
          at: new Date().toISOString(),
        }));
        connectionVersion = requiredNonnegativeInteger(connected.entityVersion, "connect.entityVersion");
        if (connectionVersion < 1) throw new Error("Agent connection version is invalid");
        if (this.dependencies.atomicInstanceConnect) {
          this.dependencies.observeAgentLaunchStage?.("instance_connect", "ok", performance.now() - connectStarted);
        }
        const pushed = typeof value.channelId === "string" ? this.dependencies.invocationsChanged?.(value.channelId) : undefined;
        if (pushed) this.dependencies.runInBackground?.(pushed);
      } catch (error) {
        if (this.dependencies.atomicInstanceConnect) {
          this.dependencies.observeAgentLaunchStage?.("instance_connect", "error", performance.now() - connectStarted);
        }
        if (error instanceof ControlError) {
          if (error.code === "agent_run_not_live") throw new RuntimeClientOperationError("agent_run_not_live");
          if (error.code === "agent_instance_not_live") throw new RuntimeClientOperationError("agent_instance_not_live");
          if (error.status >= 400 && error.status < 500 && error.code !== "conflict") throw error;
        }
        const recovered = recordValue((await this.readRun(principal.runId, principal.ownerUserId)).run, "run");
        liveRunStatus(recovered.status);
        const recoveredVersion = recovered.instanceVersion;
        if (recovered.instanceId === value.instanceId && isLiveAgentStatus(recovered.instanceStatus) &&
            Number.isSafeInteger(recoveredVersion) &&
            Number(recoveredVersion) >= (this.dependencies.atomicInstanceConnect ? expectedVersion + 1 : 1)) {
          instanceStatus = recovered.instanceStatus;
          connectionVersion = Number(recoveredVersion);
          if (this.dependencies.atomicInstanceConnect) value.status = "running";
        } else {
          throw error;
        }
      }
      instanceStatus = "online";
      if (this.dependencies.atomicInstanceConnect) value.status = "running";
    }
    let initialJoinWatermark = connectMessage && wasStarting
      ? sanitizeRunLaunchContextWatermark(metadata.launchContextWatermark)
      : undefined;
    if (connectMessage && wasStarting && !initialJoinWatermark && !connectMessage.joinChannel?.editedAfter && this.dependencies.readLaunchWatermark) {
      initialJoinWatermark = sanitizeRunLaunchContextWatermark(
        await this.dependencies.readLaunchWatermark({ spaceId: principal.spaceId, runId: principal.runId }).catch(() => undefined),
      );
    }
    const instanceId = requiredString(value.instanceId, "run.instanceId");
    const run: AgentInstanceAuthorityRunBinding = omitUndefined({
      runId: requiredString(value.runId ?? value.id, "run.runId"),
      agentId: instanceId,
      instanceId,
      executionKey: requiredString(metadata.executionKey, "run.metadata.executionKey"),
      channelId: requiredString(value.channelId, "run.channelId"),
      machineId: requiredString(metadata.machineId, "run.metadata.machineId"),
      hostId: typeof metadata.hostId === "string" ? metadata.hostId : "",
      status: liveRunStatus(value.status),
      instanceStatus: liveInstanceStatus(instanceStatus),
      connectionVersion,
      presenceSequence: refreshSession && refreshSession.run.connectionVersion === connectionVersion
        ? refreshSession.run.presenceSequence
        : undefined,
      channelInstanceId: value.channelInstanceId == null ? undefined : trimNonEmpty(String(value.channelInstanceId)),
      cwd: trimNonEmpty(metadata.cwd) ?? trimNonEmpty(metadata.canonicalCwd),
      repository: typeof metadata.remoteRepo === "string" ? repoSummonReference(metadata.remoteRepo) : undefined,
      initialJoinSince: connectMessage && wasStarting ? (initialJoinWatermark?.snapshotAt ?? runCreatedAt) : undefined,
      initialJoinWatermark,
    });
    const bindingMismatch = run.runId !== principal.runId
      ? "runId"
      : liveRunAdmissionMismatches(run, principal, LIVE_RUN_ROUTED_FIELDS)[0];
    if (bindingMismatch) {
      throw new RuntimeClientOperationError("agent_run_binding_mismatch", {
        source: "authority_binding", field: bindingMismatch as "runId" | (typeof LIVE_RUN_ROUTED_FIELDS)[number],
      });
    }
    const presentation = connectMessage
      ? initialAgentInstancePresentation({ message: connectMessage, runMetadata: metadata, workspace: value.workspace })
      : undefined;
    return { user, principal, run, presentation };
  }

  private async settleRunningEvaluationTraces(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    const settle = this.dependencies.messages?.settleEvaluationTracesForInstance;
    if (!settle) return;
    try {
      await settle({
        commandId: runtimeCommandId("agent-eval-settle", `${session.run.instanceId}:${Date.now()}`),
        channelId: session.run.channelId,
        actorInstanceId: session.run.instanceId,
        principal: { kind: "agent", id: session.principal.agentId },
      });
    } catch (error) {
      console.warn("Running evaluation traces could not be settled", {
        instanceId: session.run.instanceId,
        channelId: session.run.channelId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private updateStalledNotice(
    session: Readonly<AgentInstanceRuntimeSession>,
    commandId: string,
    channelId: string,
    messageId: string,
    body: string,
    appMetadata: Record<string, unknown>,
  ) {
    return this.dependencies.messages.updateSystemNotice?.({
      commandId,
      channelId,
      messageId,
      principal: { kind: "user", id: session.principal.ownerUserId },
      source: "turn_stalled",
      instanceId: session.run.instanceId,
      body,
      appMetadata,
    });
  }

  private async noticeStalledTurn(
    session: Readonly<AgentInstanceRuntimeSession>,
    previous: AgentRuntimeState | undefined,
    next: AgentRuntimeState | undefined,
  ): Promise<void> {
    const notice = stalledTurnNotice({
      previous,
      next,
      channelId: session.run.channelId,
      instanceId: session.run.instanceId,
      now: Date.now(),
      address: `@${agentOptionalLabel(session.principal.agentName, session.run.channelInstanceId)}`,
      activeNotice: this.activeStallNotices.get(session.run.instanceId),
    });
    if (!notice || !next?.issue) return;
    const appMetadata = {
      source: "turn_stalled",
      instanceId: session.run.instanceId,
      address: notice.address,
      stalledSinceMillis: notice.sinceMillis,
      stalledMinutes: notice.minutes,
      stalledTurns: notice.stalledTurns,
    };
    const recordStall = (noticeId: string) => {
      this.activeStallNotices.set(session.run.instanceId, {
        noticeId,
        channelId: session.run.channelId,
        firstSinceMillis: notice.sinceMillis,
        lastSinceMillis: next.issue!.sinceMillis,
        lastReplyToMessageId: notice.replyToMessageId,
        stalledTurns: notice.stalledTurns,
        body: notice.body,
        appMetadata,
      });
    };
    try {
      if (notice.updateNoticeId && this.dependencies.messages.updateSystemNotice) {
        const updated = await this.updateStalledNotice(
          session, runtimeCommandId("turn-stalled-update", notice.key), session.run.channelId, notice.updateNoticeId, notice.body, appMetadata,
        );
        if (updated !== null) {
          recordStall(notice.updateNoticeId);
          return;
        }
      }
      const noticeId = runtimeCommandId("turn-stalled", notice.key);
      const ownerUserId = session.principal.ownerUserId;
      await appendNoticeWithReplyFallback(
        (replyToMessageId) => this.dependencies.messages.append({
          commandId: runtimeCommandId("agent-append", noticeId),
          messageId: noticeId,
          channelId: session.run.channelId,
          body: notice.body,
          messageKind: "xmatrix.system.runtime-failure",
          principal: { kind: "user", id: ownerUserId },
          senderSnapshot: productAgentSystemNoticeSenderSnapshot(ownerUserId),
          residual: {
            ...(replyToMessageId ? { replyToMessageId } : {}),
            appMetadata: { xmatrixProvenance: "system_fact", xmatrixSystemNotice: true, ...appMetadata },
          },
        }, { actorUserId: ownerUserId }).catch((error) => {
          if (!isCommittedIdentityConflict(error)) throw error;
        }),
        notice.replyToMessageId,
        (error) => error instanceof RuntimeAuthorityOperationError && error.status === 400 && error.authorityCode === "invalid_reply_target",
      );
      recordStall(noticeId);
    } catch (error) {
      console.error("Stalled turn notice could not be posted", error);
    }
  }

  private async recoverActiveStallNotice(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    const active = this.activeStallNotices.get(session.run.instanceId);
    if (!active) return;
    this.activeStallNotices.delete(session.run.instanceId);
    if (!this.dependencies.messages.updateSystemNotice || !active.body || !active.appMetadata) return;
    const recoveredAt = new Date().toISOString();
    await this.updateStalledNotice(
      session,
      runtimeCommandId("turn-stalled-recovered", `${active.noticeId}:${recoveredAt}`),
      active.channelId,
      active.noticeId,
      active.body,
      { ...active.appMetadata, xmatrixStallRecoveredAt: recoveredAt },
    )?.catch(() => undefined);
  }

  private async withdrawQuestion(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"harness_question_closed">,
  ): Promise<AuthorityOutput> {
    if (typeof message.cardRequestId !== "string" || !/^[a-zA-Z0-9_-]{1,160}$/u.test(message.cardRequestId)) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    if (!this.dependencies.settleQuestionnaire) throw new Error("Questionnaire authority is unavailable");
    const channelId = session.run.channelId;
    const cardMessageId = runtimeCommandId("message", message.cardRequestId);
    await this.dependencies.settleQuestionnaire({
      channelId,
      messageId: cardMessageId,
      settlement: { state: "cancelled", ...(message.reason === "interrupted" ? { reason: "interrupted" } : {}) },
      askedByInstanceId: session.run.instanceId,
    });
    await this.dependencies.withdrawHarnessQuestion?.({
      channelId, cardMessageId, instanceId: session.run.instanceId,
    }).catch(() => undefined);
    return message.requestId ? createPongFrame(message.requestId) : undefined;
  }

  private async settleQueuedSwitch(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_control_switch_applied">,
  ): Promise<AuthorityOutput> {
    if (!trimNonEmpty(message.switchRequestId) || (message.kind !== "model" && message.kind !== "effort") || !trimNonEmpty(message.selected)) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    await this.dependencies.settleQueuedControlSwitch?.({ session, message });
    return message.requestId ? createPongFrame(message.requestId) : undefined;
  }

  private async reportParameterControl(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_parameter_control_result">,
  ): Promise<AuthorityOutput> {
    const sourceMessageId = trimNonEmpty(message.sourceMessageId, 300);
    if (message.channelId !== session.run.channelId || !sourceMessageId) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    const label = agentOptionalLabel(session.principal.agentName, session.run.channelInstanceId);
    await this.dependencies.recordCommandResult?.({
      channelId: session.run.channelId,
      spaceId: session.principal.spaceId,
      messageId: sourceMessageId,
      key: `parameter-control:${session.run.instanceId}`.slice(0, 120),
      entry: { note: { text: parameterControlNotice(label, message), code: "parameter_control" } },
    });
    return undefined;
  }

  private async persistTurnFailureNotice(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_lifecycle">,
    noticeId: string | undefined,
  ): Promise<void> {
    if (!shouldPersistAgentTurnFailureNotice(message)) return;
    const refused = message.reason === AGENT_SIGNED_OUT_LIFECYCLE_REASON && this.dependencies.signedOutTurn
      ? await this.dependencies.signedOutTurn(session).catch((error: unknown) => {
        console.error("Signed-out harness could not be read for the turn-failure notice", error);
        return undefined;
      })
      : undefined;
    const credentialRefused = message.reason === AGENT_TURN_FAILURE_LIFECYCLE_REASON && isHarnessCredentialRefusalError(message.detail);
    if ((message.reason === AGENT_SIGNED_OUT_LIFECYCLE_REASON || credentialRefused) && this.dependencies.recordSignedOutTurn) {
      await this.dependencies.recordSignedOutTurn(session).catch((error: unknown) => {
        console.error("Signed-out turn timestamp could not be recorded", error);
      });
    }
    const command = agentTurnFailureAppendCommand({
      runId: session.principal.runId,
      instanceId: session.run.instanceId,
      executionKey: session.principal.executionKey,
      agentId: session.principal.agentId,
      agentName: session.principal.agentName,
      ownerUserId: session.principal.ownerUserId,
      channelId: message.channelId || session.principal.channelId,
      detail: message.detail,
      pendingTasks: message.pendingTasks,
      reason: message.reason,
      resetsAt: message.resetsAt,
      ...(refused ? { signedOut: refused.signedOut, ...(refused.summon ? { summon: refused.summon } : {}) } : {}),
      noticeId,
      senderSnapshot: agentMessagePresentation(session.presentation) ?? {},
    });
    if (!command) return;
    const usageLimited = isAgentUsageLimitLifecycle(message);
    const limit = usageLimited ? await this.holdUsageLimitedInstance(session, message, command.messageId) : undefined;
    if ((!usageLimited || limit?.usedUp === "scope" || limit?.usedUp === "unresolved") &&
        await this.dependencies.recordRepeat?.({ ownerUserId: session.principal.ownerUserId, command: command.payload })) {
      return;
    }
    try {
      await this.dependencies.messages.append(command.payload, { actorUserId: session.principal.ownerUserId });
    } catch (error) {
      if (!isCommittedIdentityConflict(error)) {
        console.error("Agent turn-failure notice could not be committed", error);
        return;
      }
    }
    if (!usageLimited) return;
    if (limit?.usedUp === "scope" || limit?.usedUp === "unresolved") {
      await this.offerUsageLimitRetry(session, command.messageId, limit);
    } else {
      const target = usageLimitHandoffTarget(session.principal.agentName, session.run.channelInstanceId);
      const holdsNorn = await this.dependencies.holdsNornRequest?.(session).catch((error: unknown) => {
        console.error("Norn requests of a usage-limited Run could not be read", error);
        return false;
      }) ?? false;
      if (target && !holdsNorn) await this.handOffUsageLimitedInstance(session, command.messageId, target);
    }
  }

  private async holdUsageLimitedInstance(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_lifecycle">,
    sourceMessageId: string,
  ): Promise<RegistrationUsageLimit | undefined> {
    const ids = await usageLimitHandoffIds(sourceMessageId);
    const billingRefusal = isAccountBillingRefusalError(message.detail);
    const scopedBillingRefusal = billingRefusal && isScopedBillingRefusalError(message.detail);
    const explicitScope = typeof message.quotaScope === "string" ? message.quotaScope.slice(0, 64) : undefined;
    const quotaScopeReason = typeof message.quotaScopeReason === "string" ? message.quotaScopeReason.slice(0, 64) : undefined;
    const inferredScope = !explicitScope && scopedBillingRefusal
      ? agentModelEntry(session.presentation?.models, session.presentation?.model)?.quotaScopes
        ?.map((scope) => scope.trim()).find(Boolean)?.slice(0, 64)
      : undefined;
    const quotaScope = explicitScope ?? inferredScope;
    try {
      return await this.dependencies.runtime.holdUsageLimit(omitUndefined({
        commandId: ids.commandId,
        actorUserId: session.principal.ownerUserId,
        channelId: session.run.channelId,
        sourceInstanceId: session.run.instanceId,
        resetsAt: typeof message.resetsAt === "string" ? message.resetsAt.slice(0, 64) : undefined,
        quotaScope,
        quotaScopeReason,
        usage: message.usage && typeof message.usage === "object" ? message.usage : undefined,
        billingRefusal: billingRefusal || undefined,
        scopedBillingRefusal: scopedBillingRefusal || undefined,
      }));
    } catch (error) {
      console.error("Agent usage limit could not be recorded", error);
      return undefined;
    }
  }

  private async offerUsageLimitRetry(
    session: Readonly<AgentInstanceRuntimeSession>,
    sourceMessageId: string,
    limit: Exclude<RegistrationUsageLimit, { usedUp: "account" }>,
  ): Promise<void> {
    if (!this.dependencies.offerUsageLimitRetry) return;
    const presentation = session.presentation;
    const model = presentation?.model ?? "";
    const row = presentation?.models?.find((entry) => entry.model === model || entry.id === model);
    try {
      await this.dependencies.offerUsageLimitRetry({
        channelId: session.run.channelId,
        actorUserId: session.principal.ownerUserId,
        sourceMessageId,
        sourceMention: `@${agentOptionalLabel(session.principal.agentName, session.run.channelInstanceId)}`,
        sourceRunId: session.principal.runId,
        sourceInstanceId: session.run.instanceId,
        model: { model, quotaScopes: limit.usedUp === "scope" ? [limit.scope] : row?.quotaScopes ?? [] },
      });
    } catch (error) {
      console.error("Agent usage-limit retry could not be offered", error);
    }
  }

  private async handOffUsageLimitedInstance(
    session: Readonly<AgentInstanceRuntimeSession>,
    sourceMessageId: string,
    target: { readonly target: string; readonly ordinal: number },
  ): Promise<void> {
    if (!this.dependencies.handoffUsageLimitedInstance) return;
    const ids = await usageLimitHandoffIds(sourceMessageId);
    try {
      await this.dependencies.handoffUsageLimitedInstance({
        channelId: session.run.channelId,
        actorUserId: session.principal.ownerUserId,
        requestId: ids.commandId,
        target: target.target,
        ordinal: target.ordinal,
        instanceId: session.run.instanceId,
        sourceMessageId,
      });
    } catch (error) {
      if (isCommittedIdentityConflict(error)) return;
      console.error("Agent usage-limit handoff could not be reconciled", error);
    }
  }

  private async appendMessage(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"channel_message">,
  ): Promise<AgentInstanceServerMessage> {
    if (Object.keys(message).some((field) => !ALLOWED_APPEND_FIELDS.has(field))) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    const appMetadata: Record<string, unknown> = {
      ...callerMessageMetadata(message.metadata),
      ...(message.appMentions?.length ? { appMentions: message.appMentions } : {}),
    };
    const isQuestionnaire = appMetadata.kind === HARNESS_QUESTIONNAIRE_KIND;
    if (isQuestionnaire) appMetadata.xmatrixQuestionnaireInstanceId = session.run.instanceId;
    const messageId = runtimeCommandId("message", message.requestId);
    if (isQuestionnaire && this.dependencies.registerHarnessQuestion) {
      const requestKey = trimNonEmpty(appMetadata.requestKey);
      const presentation = normalizeNornCardPresentation({ questions: appMetadata.questions });
      if (requestKey && presentation?.questions?.length) {
        const nornCard = await this.dependencies.registerHarnessQuestion(omitUndefined({
          channelId: message.channelId,
          cardMessageId: messageId,
          ownerUserId: session.principal.ownerUserId,
          instanceId: session.run.instanceId,
          agentName: session.principal.agentName,
          harness: typeof appMetadata.harness === "string" ? appMetadata.harness : undefined,
          source: typeof appMetadata.source === "string" ? appMetadata.source : undefined,
          requestKey,
          questions: presentation.questions,
        })).catch(() => undefined);
        if (nornCard) appMetadata.nornRequest = nornCard;
      }
    }
    const residual = omitUndefined({
      replyToMessageId: message.replyToMessageId || undefined,
      appMetadata: Object.keys(appMetadata).length > 0 ? appMetadata : undefined,
    });
    return this.appendAsRun(session, message.requestId, omitUndefined({
      messageId,
      commandPrefix: "agent-append",
      channelId: message.channelId,
      body: message.body,
      residual: Object.keys(residual).length > 0 ? residual : undefined,
      waitsOnUserIds: isQuestionnaire ? [session.principal.ownerUserId] : undefined,
    }));
  }

  private async appendActivity(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"channel_activity">,
  ): Promise<AgentInstanceServerMessage> {
    if (Object.keys(message).some((field) => !ALLOWED_ACTIVITY_FIELDS.has(field))) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    const explicitAfterMessageId = validatedActivityAnchorId(message.afterMessageId, "after_message_id", session.clientVersion);
    const explicitUnderMessageId = validatedActivityAnchorId(message.underMessageId, "under_message_id", session.clientVersion);
    if (explicitAfterMessageId !== undefined && explicitUnderMessageId !== undefined) {
      throw new RuntimeClientOperationError("invalid_channel_activity", {
        reason: "placement_conflict", clientVersion: session.clientVersion,
      });
    }
    let activity;
    try {
      activity = normalizeChannelActivity(message.activity);
    } catch (error) {
      if (error instanceof ChannelActivityInvalid) {
        throw new RuntimeClientOperationError(
          error.reason === "plan_retired" ? "channel_activity_retired" : "invalid_channel_activity",
          { reason: error.reason, clientVersion: session.clientVersion },
        );
      }
      throw error;
    }
    const clientMessageId = validatedActivityMessageId(message.messageId, session.clientVersion);
    const messageId = clientMessageId ?? runtimeCommandId("activity", message.requestId);
    if (activity.kind === "work" && this.dependencies.messages.upsertEvaluationTrace) {
      await this.dependencies.messages.upsertEvaluationTrace({
        commandId: runtimeCommandId("agent-eval-trace", message.requestId),
        channelId: message.channelId,
        evaluationId: activity.evaluationId ?? clientMessageId ?? messageId,
        subjectBlockId: activity.subjectBlockId ?? explicitUnderMessageId ?? explicitAfterMessageId ?? null,
        actorInstanceId: session.run.instanceId,
        actorName: agentOptionalLabel(session.principal.agentName, session.run.channelInstanceId),
        principal: { kind: "agent", id: session.principal.agentId },
        turn: omitUndefined({
          turnId: activity.turnId ?? clientMessageId ?? messageId,
          startedAt: activity.startedAt,
          endedAt: activity.endedAt,
          steps: activity.steps,
          inProgress: activity.inProgress ? (true as const) : undefined,
        }),
      });
      if (activity.steps.length > 0) await this.recoverActiveStallNotice(session);
      return dispatchedReply(message.requestId, messageId, message.channelId);
    }
    if (activity.kind === "work" && clientMessageId && this.dependencies.messages.updateWorkActivity) {
      const updated = await this.dependencies.messages.updateWorkActivity({
        commandId: runtimeCommandId("agent-activity-update", message.requestId),
        channelId: message.channelId,
        messageId: clientMessageId,
        principal: { kind: "agent", id: session.principal.agentId, writeProof: agentRunProof(session) },
        activity,
      });
      if (updated !== null) {
        requiredNonnegativeInteger(updated.sequence, "update-work-activity.sequence");
        return dispatchedReply(message.requestId, clientMessageId, message.channelId);
      }
    }
    const runtimeState = session.presentation?.runtimeState;
    const inferredAfterMessageId = (activity.kind === "work" || activity.kind === "pull_request") &&
      explicitAfterMessageId === undefined && explicitUnderMessageId === undefined &&
      (runtimeState?.activeChannelId === undefined || runtimeState.activeChannelId === message.channelId)
      ? runtimeState?.activeMessageId
      : undefined;
    const effectiveAfterMessageId = explicitAfterMessageId ?? inferredAfterMessageId;
    const activityMetadata = { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: activity };
    const baseActivity = {
      messageId,
      commandPrefix: "agent-activity",
      channelId: message.channelId,
      body: channelActivityLine(activity),
      messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND,
    };
    let appended: AgentInstanceServerMessage;
    try {
      appended = await this.appendAsRun(session, message.requestId, omitUndefined({
        ...baseActivity,
        residual: omitUndefined({ appMetadata: activityMetadata, afterMessageId: effectiveAfterMessageId }),
        afterMessageId: effectiveAfterMessageId,
        underMessageId: explicitUnderMessageId,
      }));
    } catch (error) {
      if (inferredAfterMessageId !== undefined && error instanceof RuntimeAuthorityOperationError && error.authorityCode === "invalid_position_target") {
        appended = await this.appendAsRun(session, message.requestId, { ...baseActivity, residual: { appMetadata: activityMetadata } });
      } else {
        throw error;
      }
    }
    if (activity.kind === "pull_request" && this.dependencies.pullRequestOpened) {
      const subscribed = this.dependencies.pullRequestOpened(omitUndefined({
        spaceId: session.principal.spaceId,
        channelId: message.channelId,
        ownerUserId: session.principal.ownerUserId,
        repository: activity.repository,
        number: activity.number,
        commandId: messageId,
        subscriberInstanceId: session.run.instanceId,
        underMessageId: explicitUnderMessageId ?? effectiveAfterMessageId,
      })).catch((error: unknown) => reportPullRequestSubscriptionFailure("subscribe", error));
      if (this.dependencies.runInBackground) this.dependencies.runInBackground(subscribed);
      else await subscribed;
    }
    return appended;
  }

  private async appendAsRun(
    session: Readonly<AgentInstanceRuntimeSession>,
    requestId: string | undefined,
    input: {
      messageId: string;
      commandPrefix: string;
      channelId: string;
      body: string;
      messageKind?: string;
      afterMessageId?: string;
      underMessageId?: string;
      residual?: Record<string, unknown>;
      waitsOnUserIds?: string[];
    },
  ): Promise<AgentInstanceServerMessage> {
    const result = await this.dependencies.messages.append(omitUndefined({
      commandId: runtimeCommandId(input.commandPrefix, input.messageId),
      messageId: input.messageId,
      channelId: input.channelId,
      body: input.body,
      messageKind: input.messageKind,
      afterMessageId: input.afterMessageId,
      underMessageId: input.underMessageId,
      principal: { kind: "agent" as const, id: session.principal.agentId },
      agentRunProof: agentRunProof(session),
      senderSnapshot: agentMessagePresentation(session.presentation) ?? {},
      residual: input.residual,
      waitsOnUserIds: input.waitsOnUserIds,
    }), { actorUserId: session.principal.ownerUserId, senderRunId: session.principal.runId });
    requiredNonnegativeInteger(result.sequence, "append-message.sequence");
    await this.recoverActiveStallNotice(session);
    return dispatchedReply(requestId, input.messageId, input.channelId);
  }

  private agentStreamSender(session: Readonly<AgentInstanceRuntimeSession>): MessageSender {
    const pres = session.presentation;
    return omitUndefined({
      kind: "agent" as const,
      identityId: session.principal.agentId,
      label: session.principal.agentName,
      agentName: session.principal.agentName,
      userId: session.principal.ownerUserId,
      email: "",
      instanceId: session.run.instanceId,
      channelInstanceId: session.run.channelInstanceId || undefined,
      gitBranch: pres?.gitBranch || undefined,
      model: pres?.model || undefined,
      effort: pres?.effort || undefined,
    });
  }

  private recordBlockStreamLiveRev(blockId: string, liveRev: number | undefined): void {
    if (!isPositiveSafeInt(liveRev)) return;
    if (liveRev <= (this.lastBlockStreamLiveRev.get(blockId) ?? 0)) return;
    boundedMapSet(this.lastBlockStreamLiveRev, blockId, liveRev, MAX_TRACKED_BLOCK_STREAM_REVS);
  }

  private cancelPendingDisconnectStreamAbort(instanceId: string): void {
    const pending = this.pendingDisconnectStreamAborts.get(instanceId);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingDisconnectStreamAborts.delete(instanceId);
    pending.resolve();
  }

  private async scheduleOrAbortBlockStreamsOnDisconnect(instanceId: string): Promise<void> {
    if (!this.activeBlockStreams.has(instanceId) || !this.dependencies.blockStream) return;
    const graceMs = this.dependencies.disconnectStreamAbortGraceMs ?? AGENT_DISCONNECT_STREAM_ABORT_GRACE_MS;
    this.cancelPendingDisconnectStreamAbort(instanceId);
    if (graceMs <= 0) {
      await this.releaseActiveBlockStreams(instanceId, "disconnect");
      return;
    }
    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => { resolveDone = resolve; });
    const entry = { timer: undefined as unknown as ReturnType<typeof setTimeout>, resolve: resolveDone };
    entry.timer = setTimeout(() => {
      if (this.pendingDisconnectStreamAborts.get(instanceId) !== entry) { resolveDone(); return; }
      this.pendingDisconnectStreamAborts.delete(instanceId);
      void this.releaseActiveBlockStreams(instanceId, "disconnect").finally(resolveDone);
    }, graceMs);
    if (typeof (entry.timer as { unref?: () => void }).unref === "function") (entry.timer as { unref: () => void }).unref();
    this.pendingDisconnectStreamAborts.set(instanceId, entry);
    this.dependencies.runInBackground?.(done);
  }

  private trackActiveBlockStream(instanceId: string, tracked: TrackedAgentBlockStream): void {
    let streams = this.activeBlockStreams.get(instanceId);
    if (!streams) this.activeBlockStreams.set(instanceId, streams = new Map());
    streams.set(tracked.blockId, tracked);
    this.recordBlockStreamLiveRev(tracked.blockId, tracked.lastLiveRev);
  }

  private untrackActiveBlockStream(instanceId: string, blockId: string): void {
    const streams = this.activeBlockStreams.get(instanceId);
    if (!streams) return;
    streams.delete(blockId);
    if (streams.size === 0) {
      this.activeBlockStreams.delete(instanceId);
      this.cancelPendingDisconnectStreamAbort(instanceId);
    }
  }

  private async releaseActiveBlockStreams(instanceId: string, reason: "disconnect" | "unregister"): Promise<void> {
    this.cancelPendingDisconnectStreamAbort(instanceId);
    const streams = this.activeBlockStreams.get(instanceId);
    if (!streams || !this.dependencies.blockStream) return;
    this.activeBlockStreams.delete(instanceId);
    await Promise.all([...streams.values()].map(async (tracked) => {
      if (reason === "disconnect") this.forgetBlockState?.(tracked.channelId, tracked.blockId);
      await this.abortBlockStream(instanceId, tracked.channelId, tracked.blockId, reason === "unregister");
    }));
  }

  private applyBlockStateFrame(blockId: string, stateFrame: HumanChannelBlockStateMessage | undefined, publish = true): void {
    if (!stateFrame) return;
    this.recordBlockStreamLiveRev(blockId, stateFrame.liveRev);
    if (publish) this.publishBlockState?.(stateFrame);
  }

  private async abortBlockStream(ownerId: string, channelId: string, blockId: string, publish: boolean) {
    const res = await this.dependencies.blockStream!.abort({ channelId, blockId, ownerId }).catch(() => undefined);
    this.applyBlockStateFrame(blockId, res?.stateFrame, publish);
    return res;
  }

  private openTrackedBlockStream(
    ownerId: string,
    tracked: TrackedAgentBlockStream,
    initialText: string | undefined,
    initialSeq?: number,
    minLiveRevOverride?: number,
  ) {
    const minLiveRev = minLiveRevOverride ?? Math.max(tracked.lastLiveRev, this.lastBlockStreamLiveRev.get(tracked.blockId) ?? 0);
    return this.dependencies.blockStream!.open(omitUndefined({
      channelId: tracked.channelId,
      blockId: tracked.blockId,
      ownerId,
      authorLabel: tracked.authorLabel,
      mode: tracked.mode,
      initialText,
      initialSeq,
      baseBody: tracked.baseBody,
      expectedEntityVersion: tracked.expectedEntityVersion,
      placement: tracked.placement,
      from: tracked.from,
      since: tracked.since,
      minLiveRev: minLiveRev > 0 ? minLiveRev : undefined,
      principal: tracked.principal,
    }));
  }

  private blockStreamResult(
    action: "open" | "close" | "abort",
    channelId: string,
    blockId: string,
    ok: boolean,
    extra: {
      requestId?: string; entityVersion?: number; sequence?: number;
      body?: string; notice?: string; code?: string; error?: string;
    } = {},
  ): AgentInstanceServerMessage {
    return omitUndefined({
      type: "block_stream_result" as const,
      requestId: extra.requestId || undefined,
      channelId,
      blockId,
      action,
      ok,
      entityVersion: typeof extra.entityVersion === "number" ? extra.entityVersion : undefined,
      sequence: typeof extra.sequence === "number" ? extra.sequence : undefined,
      body: typeof extra.body === "string" ? extra.body : undefined,
      notice: typeof extra.notice === "string" ? extra.notice : undefined,
      code: extra.code || undefined,
      error: extra.error || undefined,
    });
  }

  private prepareBlockStreamAction<T extends { channelId: string; blockId: string; requestId?: string }>(
    action: "open" | "close",
    message: { channelId: string; blockId?: unknown; requestId?: string },
    parse: (raw: unknown) => T | null | undefined,
  ): { ok: true; parsed: T } | { ok: false; reply: AgentInstanceServerMessage } {
    const parsed = parse(message);
    if (!parsed) {
      return {
        ok: false,
        reply: this.blockStreamResult(action, message.channelId, typeof message.blockId === "string" ? message.blockId : "", false, {
          requestId: message.requestId, code: `invalid_block_stream_${action}`, error: `Invalid block_stream_${action} frame`,
        }),
      };
    }
    if (!this.dependencies.blockStream) {
      return {
        ok: false,
        reply: this.blockStreamResult(action, parsed.channelId, parsed.blockId, false, {
          requestId: parsed.requestId, code: "block_stream_unavailable", error: "Block stream DO port is unavailable",
        }),
      };
    }
    return { ok: true, parsed };
  }

  private async handleBlockStreamOpen(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"block_stream_open">,
  ): Promise<AgentInstanceServerMessage | undefined> {
    const checked = this.prepareBlockStreamAction("open", message, parseAgentBlockStreamOpen);
    if (!checked.ok) return checked.reply;
    const { parsed } = checked;
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const sender = this.agentStreamSender(session);
    const authorLabel = agentOptionalLabel(session.principal.agentName, session.run.channelInstanceId);
    const existing = this.activeBlockStreams.get(session.run.instanceId)?.get(parsed.blockId);
    const minLiveRev = Math.max(existing?.lastLiveRev ?? 0, this.lastBlockStreamLiveRev.get(parsed.blockId) ?? 0);
    const initialText = parsed.initialText ?? "";
    const candidate: TrackedAgentBlockStream = omitUndefined({
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      mode: parsed.mode,
      authorLabel,
      placement: parsed.placement,
      from: parsed.mode === "create" ? sender : undefined,
      since: parsed.mode === "create" ? (existing?.since ?? Date.now()) : undefined,
      baseBody: parsed.baseBody,
      expectedEntityVersion: parsed.expectedEntityVersion,
      principal: {
        kind: "agent" as const, id: session.principal.agentId, agentSpaceId: session.principal.spaceId,
        label: authorLabel, actorSnapshot: sender as unknown as Record<string, unknown>,
      },
      streamedText: initialText,
      lastSeq: 0,
      lastLiveRev: minLiveRev + 1,
      mirrorComplete: utf8ByteLength(initialText) <= BLOCK_STREAM_BODY_MAX_BYTES,
    });
    const res = await this.openTrackedBlockStream(session.run.instanceId, candidate, parsed.initialText, undefined, minLiveRev);
    if (res.ok) {
      candidate.lastLiveRev = res.stateFrame?.liveRev ?? (minLiveRev + 1);
      this.trackActiveBlockStream(session.run.instanceId, candidate);
      if (res.stateFrame) this.publishBlockState?.(res.stateFrame);
    }
    return !parsed.requestId && res.ok ? undefined : this.blockStreamResult("open", parsed.channelId, parsed.blockId, res.ok, {
      requestId: parsed.requestId, code: res.code, error: res.error,
    });
  }

  private async tryReopenBlockStream(
    ownerId: string,
    tracked: TrackedAgentBlockStream | undefined,
    channelId: string,
    body: string | undefined,
    seq?: number,
  ) {
    if (!tracked || tracked.channelId !== channelId || body === undefined || utf8ByteLength(body) > BLOCK_STREAM_BODY_MAX_BYTES) {
      return undefined;
    }
    return this.openTrackedBlockStream(ownerId, tracked, body, seq);
  }

  private async handleBlockStreamDelta(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"block_stream_delta">,
  ): Promise<AgentInstanceServerMessage | undefined> {
    const parsed = parseAgentBlockStreamDelta(message);
    if (!parsed || !this.dependencies.blockStream) return undefined;
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const tracked = this.activeBlockStreams.get(session.run.instanceId)?.get(parsed.blockId);
    const res = await this.dependencies.blockStream.delta({
      channelId: parsed.channelId, blockId: parsed.blockId, ownerId: session.run.instanceId, seq: parsed.seq, append: parsed.append,
    });
    if (res.ok && !res.duplicate && res.stateFrame) {
      if (tracked && parsed.seq > tracked.lastSeq) {
        tracked.lastSeq = parsed.seq;
        if (tracked.mirrorComplete) {
          const nextText = `${tracked.streamedText}${parsed.append}`;
          if (utf8ByteLength(nextText) <= BLOCK_STREAM_BODY_MAX_BYTES) tracked.streamedText = nextText;
          else tracked.mirrorComplete = false;
        }
        tracked.lastLiveRev = Math.max(tracked.lastLiveRev, res.stateFrame.liveRev);
      }
      this.applyBlockStateFrame(parsed.blockId, res.stateFrame);
      return undefined;
    }
    if (!res.ok && res.code === "block_stream_not_open" && tracked?.mirrorComplete && parsed.seq === tracked.lastSeq + 1) {
      const nextText = `${tracked.streamedText}${parsed.append}`;
      const minLiveRev = Math.max(tracked.lastLiveRev, this.lastBlockStreamLiveRev.get(parsed.blockId) ?? 0);
      const reopened = await this.tryReopenBlockStream(session.run.instanceId, tracked, parsed.channelId, nextText, parsed.seq);
      if (reopened?.ok) {
        tracked.streamedText = nextText;
        tracked.lastSeq = parsed.seq;
        const nextRev = reopened.stateFrame?.liveRev ?? (minLiveRev + 1);
        tracked.lastLiveRev = Math.max(tracked.lastLiveRev, nextRev);
        this.recordBlockStreamLiveRev(parsed.blockId, nextRev);
        if (reopened.stateFrame) this.publishBlockState?.(reopened.stateFrame);
      }
    }
    return undefined;
  }

  private async handleBlockStreamClose(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"block_stream_close">,
  ): Promise<AgentInstanceServerMessage> {
    const checked = this.prepareBlockStreamAction("close", message, parseAgentBlockStreamClose);
    if (!checked.ok) return checked.reply;
    const { parsed } = checked;
    const rejectAndAbort = async (code: string, error: string): Promise<AgentInstanceServerMessage> => {
      this.untrackActiveBlockStream(session.run.instanceId, parsed.blockId);
      await this.abortBlockStream(session.run.instanceId, parsed.channelId, parsed.blockId, true);
      return this.blockStreamResult("close", parsed.channelId, parsed.blockId, false, { requestId: parsed.requestId, code, error });
    };
    if (typeof parsed.finalBody === "string" && containsRawSayMarker(parsed.finalBody)) {
      return rejectAndAbort("raw_say_marker_in_message_body", "Refusing raw ⟦say⟧ reply markers in message body");
    }
    if (parsed.launch !== true && typeof parsed.finalBody === "string" && summonMentions(parsed.finalBody).length > 0) {
      return rejectAndAbort("agent_instance_required", "Mention an existing @agent:N instance or pass launch to start a new Agent");
    }
    const sender = this.agentStreamSender(session);
    const senderSnapshot = { ...sender, ...agentMessagePresentation(session.presentation) };
    const appMetadata = parsed.metadata ? callerMessageMetadata(parsed.metadata) : {};
    const runProof = agentRunProof(session);
    const principal = { kind: "agent" as const, id: session.principal.agentId, agentSpaceId: session.principal.spaceId, writeProof: runProof };
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const trackedBeforeClose = this.activeBlockStreams.get(session.run.instanceId)?.get(parsed.blockId);
    const closePayload = omitUndefined({
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      ownerId: session.run.instanceId,
      finalBody: parsed.finalBody,
      actorUserId: session.principal.ownerUserId,
      senderInstanceId: session.run.instanceId,
      senderRunId: session.principal.runId,
      fallbackSender: sender as unknown as Record<string, unknown>,
      createCommand: omitUndefined({
        commandId: runtimeCommandId("agent-stream-create", parsed.requestId),
        messageId: parsed.blockId,
        channelId: parsed.channelId,
        principal,
        agentRunProof: runProof,
        senderSnapshot,
        finalReplyExecutionId: parsed.finalReplyExecutionId || undefined,
        readThroughSequence: parsed.readThroughSequence,
        awaitsResponse: parsed.wait,
        launch: parsed.launch,
        attachments: parsed.attachments,
        residual: Object.keys(appMetadata).length > 0 ? { appMetadata } : undefined,
      }),
      editCommand: {
        commandId: runtimeCommandId("agent-stream-edit", parsed.requestId),
        messageId: parsed.blockId,
        channelId: parsed.channelId,
        actorSnapshot: senderSnapshot,
        principal,
      },
    });
    let res = await this.dependencies.blockStream!.close(closePayload);
    if (!res.ok && res.code === "block_stream_not_open") {
      const recoveryBody = parsed.finalBody ?? (trackedBeforeClose?.mirrorComplete ? trackedBeforeClose.streamedText : undefined);
      const reopened = await this.tryReopenBlockStream(session.run.instanceId, trackedBeforeClose, parsed.channelId, recoveryBody);
      if (reopened?.ok) res = await this.dependencies.blockStream!.close(closePayload);
    }
    if (res.code !== "block_stream_prefix_mismatch") this.untrackActiveBlockStream(session.run.instanceId, parsed.blockId);
    if (res.ok) {
      await this.recoverActiveStallNotice(session);
      this.lastBlockStreamLiveRev.delete(parsed.blockId);
      if (res.stateFrame) this.publishBlockState?.(res.stateFrame);
    } else {
      this.applyBlockStateFrame(parsed.blockId, res.stateFrame);
    }
    return this.blockStreamResult("close", parsed.channelId, parsed.blockId, res.ok, {
      requestId: parsed.requestId, entityVersion: res.entityVersion, sequence: res.sequence,
      body: res.body, notice: res.notice, code: res.code, error: res.error,
    });
  }

  private async handleBlockStreamAbort(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"block_stream_abort">,
  ): Promise<AgentInstanceServerMessage | undefined> {
    const parsed = parseAgentBlockStreamAbort(message);
    if (!parsed || !this.dependencies.blockStream) return undefined;
    this.untrackActiveBlockStream(session.run.instanceId, parsed.blockId);
    const res = await this.dependencies.blockStream.abort({
      channelId: parsed.channelId, blockId: parsed.blockId, ownerId: session.run.instanceId,
    });
    this.applyBlockStateFrame(parsed.blockId, res.stateFrame);
    return parsed.requestId
      ? this.blockStreamResult("abort", parsed.channelId, parsed.blockId, res.ok, {
          requestId: parsed.requestId, code: res.code, error: res.error,
        })
      : undefined;
  }

  private async acknowledgeInboxWake(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_inbox_ack">,
  ): Promise<undefined> {
    if (!this.dependencies.agentInbox) throw new Error("Agent inbox authority is unavailable");
    const inboxId = trimNonEmpty(message.inboxId, 300);
    if (message.channelId !== session.run.channelId || !inboxId) throw new RuntimeClientOperationError("invalid_agent_message_fields");
    await this.dependencies.agentInbox.acknowledge({
      spaceId: session.principal.spaceId,
      channelId: session.run.channelId,
      instanceId: session.run.instanceId,
      inboxId,
      requestId: `agent-inbox-ack:${session.run.instanceId}:${inboxId}`.slice(0, 200),
    });
    return undefined;
  }

  private async acknowledgeMessage(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"channel_message_ack">,
  ): Promise<undefined> {
    if (legacyInboxAck(message)) {
      return this.acknowledgeInboxWake(session, { type: "agent_inbox_ack", channelId: message.channelId, inboxId: message.messageId });
    }
    const sequence = requiredNonnegativeInteger(message.sequence, "channel_message_ack.sequence");
    await this.dependencies.messages.acknowledge({
      commandId: runtimeCommandId("agent-ack", `${session.run.instanceId}:${message.channelId}:${sequence}`),
      channelId: message.channelId,
      sequence,
      principal: { kind: "agent", id: session.principal.agentId },
    });
    return undefined;
  }

  private async emitHistoryMetrics(
    session: Readonly<AgentInstanceRuntimeSession>,
    kind: "join" | "replay",
    message: Message<"join_channel"> | Message<"replay_channel_history">,
    result: AuthorityOutput,
  ): Promise<void> {
    const observability = historyObservability(result);
    if (kind === "join") {
      if (message.afterSequence !== undefined) return;
      await this.emitHistoryMetric(session, message.channelId, {
        mode: "join_birth", limit: message.historyLimit ?? 0, entryCount: 0,
        afterSequence: undefined, cursorSequence: 0, tailSequence: 0, truncated: false,
      });
      if (observability && observability.entryCount > 0) {
        await this.emitHistoryMetric(session, message.channelId, { ...observability, mode: "afterSequence" });
      }
      return;
    }
    if (observability) {
      await this.emitHistoryMetric(session, message.channelId, { ...observability, mode: "afterSequence" });
      return;
    }
    const frames = Array.isArray(result) ? result : result ? [result] : [];
    const replayed = frames.filter((frame) =>
      frame && typeof frame === "object" && (frame as { type?: string }).type === "channel_history_replay",
    ) as Array<{ message?: { sequence?: number } }>;
    const sequences = replayed.map((frame) => frame.message?.sequence).filter((v): v is number => Number.isSafeInteger(v));
    const replayedSequence = sequences.length ? Math.max(...sequences) : 0;
    await this.emitHistoryMetric(session, message.channelId, {
      mode: "afterSequence", limit: message.historyLimit ?? 0, entryCount: replayed.length,
      afterSequence: message.afterSequence ?? 0, cursorSequence: message.afterSequence ?? 0,
      replayedSequence, tailSequence: replayedSequence, truncated: false,
    });
  }

  private async emitHistoryMetric(
    session: Readonly<AgentInstanceRuntimeSession>,
    channelId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    const cells = this.dependencies.runtimeCells?.(session.principal.ownerUserId) ?? [];
    if (cells.length === 0) return;
    const event = {
      id: crypto.randomUUID(),
      type: "channel_history_replayed" as const,
      workspaceUserId: session.principal.ownerUserId,
      agentId: session.principal.agentId,
      agentName: session.principal.agentName,
      channelId,
      metadata,
      timestamp: new Date().toISOString(),
    };
    try {
      await Promise.all(cells.map((cell) => cell.fetch(new Request(
        "https://relay-runtime/internal/product-human/observable-event",
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: session.principal.ownerUserId, event }) },
      ))));
    } catch {
      // Best-effort observability.
    }
  }

  private async unregister(session: Readonly<AgentInstanceRuntimeSession>, requestId?: string): Promise<AgentInstanceServerMessage> {
    const metadata = recordValue(recordValue((await this.readRun(session.run.runId, session.principal.ownerUserId)).run, "run").metadata, "run.metadata");
    const expectedVersion = requiredNonnegativeInteger(session.run.connectionVersion, "connectionVersion");
    if (expectedVersion < 1) throw new Error("Agent connection version is invalid");
    await this.dependencies.runtime.transition({
      commandId: runtimeVersionedCommandId("agent-unregister", session.run.instanceId, expectedVersion),
      actorUserId: session.principal.ownerUserId,
      at: new Date().toISOString(),
      kind: "instance_transition",
      spaceId: session.principal.spaceId,
      channelId: session.run.channelId,
      instanceId: session.run.instanceId,
      expectedVersion,
      status: "offline",
      terminal: agentInstanceUnregisterIsTerminal(metadata),
    });
    await this.teardownSession(session, true);
    return { type: "unregistered", requestId };
  }
}

function isCommittedIdentityConflict(error: unknown): boolean {
  return error instanceof RuntimeAuthorityOperationError && error.committedIdentityConflict;
}

function agentRunProof(session: Readonly<AgentInstanceRuntimeSession>) {
  return { runId: session.principal.runId, instanceId: session.run.instanceId, executionKey: session.principal.executionKey };
}

function dispatchedReply(requestId: string | undefined, messageId: string, channelId: string): AgentInstanceServerMessage {
  return { type: "channel_message_dispatched", requestId, messageId, channelId, recipients: [] };
}

const ALLOWED_APPEND_FIELDS = new Set(["appMentions", "body", "channelId", "metadata", "replyToMessageId", "requestId", "type"]);
const ALLOWED_ACTIVITY_FIELDS = new Set(["activity", "afterMessageId", "channelId", "messageId", "requestId", "type", "underMessageId"]);
const EXPECTED_TRANSPORT_OFFLINE_FENCE_CODES = new Set(["conflict", "not_found", "space_not_found"]);
const ACTIVITY_MESSAGE_ID = /^[A-Za-z0-9._-]{1,160}$/u;

function isExpectedTransportOfflineFenceError(error: unknown): boolean {
  return error instanceof ControlError && error.retryable !== true && EXPECTED_TRANSPORT_OFFLINE_FENCE_CODES.has(error.code);
}

function shouldRetryTransportOfflineError(error: unknown): boolean {
  if (error instanceof DatabaseCircuitOpenError) return false;
  if (error instanceof ControlError) return error.retryable === true;
  return true;
}

function runPrincipal(v: AgentRunPrincipal): AgentInstanceRunPrincipal {
  const { ownerUserId, agentId, agentName, spaceId, runId, executionKey, channelId, machineId, hostId } = v;
  return { ownerUserId, agentId, agentName, spaceId, runId, executionKey, channelId, machineId, hostId };
}

function connectedAgent(
  user: AuthUser,
  principal: AgentInstanceRunPrincipal,
  run: AgentInstanceAuthorityRunBinding,
  message: AgentInstanceConnectMessage,
  presentation?: AgentInstancePresentation,
): SerializedAgent {
  const now = new Date().toISOString();
  const channelInstanceId = run.channelInstanceId || "1";
  return {
    id: principal.agentId,
    instanceId: run.instanceId,
    channelInstanceId,
    userId: principal.ownerUserId,
    name: principal.agentName,
    type: requiredString(message.runtime.kind, "runtime.kind"),
    lifetime: "short",
    email: user.email,
    metadata: { ...message.runContext, runId: principal.runId, executionKey: principal.executionKey },
    connectedAt: now,
    lastSeenAt: now,
    status: run.instanceStatus,
    ...agentSummaryPresentation(presentation),
    instances: [{
      ...omitUndefined({
        id: run.instanceId,
        channelInstanceId,
        channelId: principal.channelId,
        label: `${principal.agentName || "agent"}:${channelInstanceId}`,
        connectedAt: now,
        lastSeenAt: now,
        status: run.instanceStatus,
        machineId: run.machineId || undefined,
        hostId: run.hostId || undefined,
        cwd: run.cwd || undefined,
      }),
      ...presentation,
    }],
  };
}

function assertBoundChannel(session: Readonly<AgentInstanceRuntimeSession>, message: PortMessage): void {
  if ("channelId" in message && typeof message.channelId === "string" && message.channelId !== session.principal.channelId) {
    throw new RuntimeClientOperationError("agent_channel_scope_mismatch");
  }
}

function validatedActivityMessageId(value: unknown, clientVersion?: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !ACTIVITY_MESSAGE_ID.test(value)) {
    throw new RuntimeClientOperationError("invalid_channel_activity", { reason: "activity_message_id", clientVersion });
  }
  return value;
}

function validatedActivityAnchorId(value: unknown, reason: string, clientVersion?: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = trimNonEmpty(value, 160);
  if (!trimmed || /\s/u.test(trimmed)) {
    throw new RuntimeClientOperationError("invalid_channel_activity", { reason, clientVersion });
  }
  return trimmed;
}

const OBSERVABILITY_NUMERIC_KEYS = [
  "limit", "entryCount", "afterSequence", "cursorSequence", "effectiveAfterSequence", "replayedSequence", "tailSequence",
] as const;

function historyObservability(result: AuthorityOutput) {
  if (!result || typeof result !== "object") return undefined;
  const obs = (result as { observability?: Record<string, unknown> }).observability;
  if (!obs || typeof obs !== "object") return undefined;
  const fields = Object.fromEntries(OBSERVABILITY_NUMERIC_KEYS.map((k) => [k, Number(obs[k])])) as Record<
    (typeof OBSERVABILITY_NUMERIC_KEYS)[number], number
  >;
  if (!Object.values(fields).every(Number.isSafeInteger)) return undefined;
  return { mode: typeof obs.mode === "string" ? obs.mode : "afterSequence", ...fields, truncated: obs.truncated === true };
}

function requireMethods(value: object, methods: readonly string[], label: string): void {
  for (const method of methods) {
    if (typeof (value as Record<string, unknown>)[method] !== "function") {
      throw new Error(`${label} is incomplete: ${method} is required`);
    }
  }
}

function liveRunStatus(value: unknown): "starting" | "running" {
  if (value !== "starting" && value !== "running") throw new RuntimeClientOperationError("agent_run_not_live");
  return value;
}

function liveInstanceStatus(value: unknown): LiveAgentStatus {
  if (!isLiveAgentStatus(value)) throw new RuntimeClientOperationError("agent_instance_not_live");
  return value;
}

function requiredString(value: unknown, field: string): string {
  const clean = trimNonEmpty(value);
  if (!clean) throw new Error(`${field} is required`);
  return clean;
}

function requiredNonnegativeInteger(value: unknown, field: string): number {
  if (!isNonNegativeSafeInt(value)) throw new Error(`${field} is invalid`);
  return value;
}

function classifiedTurnFailure(message: Message<"agent_lifecycle">): Message<"agent_lifecycle"> {
  if (shouldPersistAgentTurnFailureNotice(message)) {
    message = { ...message, detail: safeAgentFailureDetail(message.detail) };
  }
  if (message.layer !== AGENT_TURN_FAILURE_LIFECYCLE_LAYER || message.status !== AGENT_TURN_FAILURE_LIFECYCLE_STATUS ||
      message.reason !== AGENT_TURN_FAILURE_LIFECYCLE_REASON) return message;
  const limit = agentUsageLimitFromError(message.detail);
  return limit
    ? { ...message, reason: AGENT_USAGE_LIMIT_LIFECYCLE_REASON, ...(limit.resetsAt && !message.resetsAt ? { resetsAt: limit.resetsAt } : {}) }
    : message;
}

function turnFailureLifecycle(channelId: string, error: string): Message<"agent_lifecycle"> {
  return classifiedTurnFailure({
    type: "agent_lifecycle",
    channelId,
    layer: AGENT_TURN_FAILURE_LIFECYCLE_LAYER,
    status: AGENT_TURN_FAILURE_LIFECYCLE_STATUS,
    reason: AGENT_TURN_FAILURE_LIFECYCLE_REASON,
    detail: safeAgentFailureDetail(error),
    snapshot: { run: "failed", process: "online" },
  });
}

export function parameterControlNotice(
  label: string,
  result: Pick<Message<"agent_parameter_control_result">, "parameter" | "action" | "current" | "pending" | "choices" | "notice" | "error">,
): string {
  const who = label.replace(/[@＠`\r\n]/gu, " ").trim() || "The agent";
  const text = (value: unknown) => typeof value === "string" ? boundAgentTurnFailureDetail(value).replace(/[@＠]/gu, "﹫") : "";
  const parameter = text(result.parameter);
  const named = parameter ? `\`${parameter}\`` : "a parameter";
  const err = text(result.error);
  if (err) return `Could not ${result.action === "query" ? "read" : "change"} ${named} for ${who}: ${err}`;
  const rawCurrent = text(result.current);
  const current = rawCurrent || "not reported";
  const pending = text(result.pending);
  const choices = Array.isArray(result.choices) ? result.choices.slice(0, 25).map(text).filter(Boolean) : [];
  const rawNote = text(result.notice);
  const providerNote = rawNote ? ` (${rawNote})` : "";
  if (result.action === "query") {
    return `${who} ${named}: \`${current}\`${providerNote}.` +
      (pending ? ` Pending selection: \`${pending}\`.` : "") +
      (choices.length ? ` Choices: ${choices.join(", ")}.` : "");
  }
  if (pending) return `Selected ${named} to \`${pending}\` for ${who}; awaiting provider confirmation (current: \`${current}\`)${providerNote}.`;
  return rawCurrent
    ? `Set ${named} to \`${current}\` for ${who}${providerNote}.`
    : `The provider has not reported ${named} for ${who}${providerNote}.`;
}
