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
import { consumeActiveInstancePendingSwitch } from "../registration-launch-dispatch";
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
import type { AgentRuntimeState, LiveAgentStatus, SerializedAgent } from "@xmatrix/protocol";
import {
  appendNoticeWithReplyFallback,
  stalledTurnNotice,
  type ActiveStalledTurnNotice,
} from "./agent-stalled-turn-notice";
import {
  BLOCK_STREAM_BODY_MAX_BYTES,
  BLOCK_STREAM_V1_CAPABILITY,
  normalizeAgentInstanceDurablePresentation,
  type AgentInstanceDurablePresentation,
  type BlockStreamMode,
  type BlockStreamPlacement,
  type HumanChannelBlockStateMessage,
  type MessageSender,
  utf8ByteLength,
  AGENT_SIGNED_OUT_LIFECYCLE_REASON,
  AGENT_TURN_FAILURE_LIFECYCLE_LAYER,
  AGENT_TURN_FAILURE_LIFECYCLE_REASON,
  AGENT_TURN_FAILURE_LIFECYCLE_STATUS,
  AGENT_USAGE_LIMIT_LIFECYCLE_REASON,
  PAGE_ASSISTANT_OUTPUT_CAPABILITY,
  PAGE_COWRITE_OUTPUT_CAPABILITY,
  PAGE_COWRITE_INPUT_CAPABILITY,
  agentModelEntry,
  agentUsageLimitFromError,
  isAccountBillingRefusalError,
  isHarnessCredentialRefusalError,
  isScopedBillingRefusalError,
  boundAgentTurnFailureDetail,
  safeAgentFailureDetail,
  callerMessageMetadata,
  ChannelActivityInvalid,
  CHANNEL_ACTIVITY_MESSAGE_KIND,
  CHANNEL_ACTIVITY_PROVENANCE,
  channelActivityLine,
  isAgentUsageLimitLifecycle,
  isLiveAgentStatus,
  normalizeChannelActivity,
  parseAgentBlockStreamAbort,
  parseAgentBlockStreamClose,
  parseAgentBlockStreamDelta,
  parseAgentBlockStreamOpen,
  parseInstanceRecord,
  repoSummonReference,
  sha256Hex,
  summonMentions,
} from "@xmatrix/protocol";

import { InvalidAuthTokenError, verifyAuthToken, type AgentRunPrincipal, type AuthUser } from "../auth";
import { relayRuntimeCellsForOwners } from "../relay-authority-locator";
import type { Env } from "../types";
import {
  AgentInstanceReconnectRequiredError,
  type AgentInstanceAuthorityAuthentication,
  type AgentInstanceAuthorityRunBinding,
  type AgentInstanceControlSwitchBinding,
  type AgentInstanceControlSwitchResult,
  type AgentInstanceSocketBackend,
  type AgentInstanceRunPrincipal,
  type AgentInstanceRuntimeSession,
} from "./agent-instance-port";
import {
  runtimeMessages,
  recordValue,
  runtimeCommandId,
  runtimeVersionedCommandId,
  type RuntimeMessages,
} from "./runtime-messages";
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
import {
  agentInstancePresenceCommand,
} from "./agent-instance-presence-command";
import { recordAgentLaunchStage } from "../postgres-observability";
import { captureServerErrorDiagnostic } from "../server-error-diagnostic";
import {
  agentTurnFailureAppendCommand,
  shouldPersistAgentTurnFailureNotice,
} from "./agent-turn-failure-notice";
import {
  usageLimitHandoffTarget,
  usageLimitHandoffIds,
} from "./agent-usage-limit-handoff";
import { recordInstancePresentation, runtimeRepository } from "../runtime-repository";
import { deliverQuotaWakes } from "../quota-waits";
import { holdRegistrationUsageLimit } from "../registration-launch-dispatch";
import { offerUsageLimitRecovery, type UsageLimitRecovery } from "../agent-quota-retry";
import { openNornRequests, registerHarnessQuestionInNorn, withdrawHarnessQuestionInNorn } from "../norn-programs";
import { HARNESS_QUESTIONNAIRE_KIND, normalizeNornCardPresentation, type NornRequestCardMetadata, HUB_CAPABILITY_CHANNEL_DOCUMENT_V1, HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1 } from "@xmatrix/protocol";
import { ControlError, DatabaseCircuitOpenError, readRunLaunchContextWatermark, type RegistrationUsageLimit, type RunLaunchContextWatermark } from "@xmatrix/db";
import { createPostgresAuthorityDatabase } from "../postgres-authority-fleet";
import { resolveHubHandshakeIdentity, type HubHandshakeIdentity } from "./hub-handshake-metadata";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<
  AgentInstanceClientMessage,
  { type: Type }
>;
type PortMessage = Exclude<
  AgentInstanceClientMessage,
  AgentInstanceConnectMessage | Message<"ping"> | Message<"refresh_auth">
>;
type HistoryMessage = Message<"join_channel"> | Message<"leave_channel"> |
  Message<"replay_channel_history"> | Message<"get_channel_history">;
type RuntimeSignalMessage = Exclude<
  PortMessage,
  HistoryMessage | Message<"unregister"> | Message<"channel_message"> | Message<"channel_activity"> |
  Message<"channel_message_ack"> | Message<"agent_inbox_ack"> | Message<"agent_turn_retry"> | Message<"harness_question_closed"> |
  Message<"agent_parameter_control_result"> | Message<"agent_control_switch_applied"> |
  Message<"block_stream_open"> | Message<"block_stream_delta"> |
  Message<"block_stream_close"> | Message<"block_stream_abort">
>;
type AuthorityOutput = AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined;

/**
 * Client message types accepted beyond the original protocol, advertised on
 * connect: a Hub closes the socket on an unknown type, so a newer runtime
 * sends one only when its Hub lists it.
 */
export const AGENT_INSTANCE_HUB_CAPABILITIES = ["channel_activity", "channel_activity_work", "channel_activity_work_diff", "channel_activity_work_progress", "block_evaluation_trace_v1", "agent_turn_retry", "agent_turn_retry_channel_message",
  "harness_question_closed", "agent_parameter_control_result", "agent_parameter_control_pending_v1", "switch_continuation",
  AGENT_INBOX_ACK_CAPABILITY,
  AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY, AGENT_JOIN_EDIT_CATCHUP_CAPABILITY,
  PAGE_ASSISTANT_OUTPUT_CAPABILITY, PAGE_COWRITE_OUTPUT_CAPABILITY, PAGE_COWRITE_INPUT_CAPABILITY,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1, HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  BLOCK_STREAM_V1_CAPABILITY] as const;

/** How long the Hub retains a disconnected writer's resources. Expiry is silent for readers. */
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

/** Channel history for an Agent Instance socket: join, leave, catch-up replay and paged reads. */
export interface AgentChannelHistoryPort {
  readonly readDocumentWindows?: AgentInstanceSocketBackend["readDocumentWindows"];
  join(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"join_channel">): Promise<AuthorityOutput>;
  leave(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"leave_channel">): Promise<AuthorityOutput>;
  replay(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"replay_channel_history">): Promise<AuthorityOutput>;
  history(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"get_channel_history">): Promise<AuthorityOutput>;
}

/** Bounded live/runtime telemetry sink for signals that are not product authority. */
export interface AgentInstanceRuntimeSignalsPort {
  publish(session: Readonly<AgentInstanceRuntimeSession>, message: RuntimeSignalMessage): Promise<AuthorityOutput>;
  /** Rendezvous for a live model/effort switch and the Instance result frame. */
  awaitControlResult?(
    binding: AgentInstanceControlSwitchBinding,
    timeoutMs: number,
  ): Promise<AgentInstanceControlSwitchResult>;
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
  /** Runtime cells of a Human, for Human-visible join_birth metrics (Room emitObservabilityEvent). */
  runtimeCells?(ownerUserId: string): readonly { fetch(request: Request): Promise<Response> }[];
  atomicInstanceConnect?: boolean;
  /** Reads the lock-free launch-context snapshot watermark persisted for a starting Run (for legacy-CLI join catch-up). */
  readLaunchWatermark?(input: { spaceId: string; runId: string }): Promise<RunLaunchContextWatermark | undefined>;
  /** Keep work alive past the socket operation that started it. */
  runInBackground?(task: Promise<unknown>): void;
  /** Subscribe the conversation to a pull request its Run opened (conversation-activity.md §3.6). */
  pullRequestOpened?(input: { spaceId: string; channelId: string; ownerUserId: string; repository: string;
    number: number; commandId: string; subscriberInstanceId?: string;
    underMessageId?: string; afterMessageId?: string }): Promise<unknown>;
  turnRetry?(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_turn_retry">): Promise<AuthorityOutput>;
  /** A turn its program refused as signed out: what its notice offers (signedOutTurn). */
  signedOutTurn?(session: Readonly<AgentInstanceRuntimeSession>): Promise<SignedOutRefusal | undefined>;
  /** Record that a connected Run refused a turn as signed out (`turnSignedOutAt`). */
  recordSignedOutTurn?(session: Readonly<AgentInstanceRuntimeSession>): Promise<unknown>;
  /** Settle a questionnaire card once in place (settleQuestionnaireInPlace). */
  settleQuestionnaire?(input: Parameters<typeof settleQuestionnaireInPlace>[1]): ReturnType<typeof settleQuestionnaireInPlace>;
  /** Durable Agent Inbox wakes: replay pending on connect and ack consumed wakes. */
  agentInbox?: {
    listPending(input: {
      limit: number; afterInboxId?: string;
      spaceId: string; channelId: string; instanceId: string; requestId: string;
    }): Promise<readonly {
      channelId: string; inboxId: string; wakeKind: string; body: string; createdAt: string;
      sourceBlockId: string | null; payload: Record<string, unknown>;
    }[]>;
    acknowledge(input: {
      spaceId: string; channelId: string; inboxId: string; instanceId: string; requestId: string;
    }): Promise<boolean>;
  };
  /** Record a command or parameter control outcome in place on its source block (recordCommandResult). */
  recordCommandResult?(input: Parameters<typeof recordCommandResult>[1]): Promise<void>;
  /** Mirror a harness questionnaire into the unified Norn request ledger (Phase 3A). */
  registerHarnessQuestion?(input: Parameters<typeof registerHarnessQuestionInNorn>[1]): Promise<NornRequestCardMetadata | undefined>;
  /** Cancel a harness-bridged Norn request when its harness withdraws the card. */
  withdrawHarnessQuestion?(input: Parameters<typeof withdrawHarnessQuestionInNorn>[1]): Promise<void>;
  observeAgentLaunchStage?(stage: string, outcome: "ok" | "error", durationMs: number): void;
  /** Tell the Channel's people its summon chips changed (publishChannelInvocationsChanged). */
  invocationsChanged?(channelId: string): Promise<void>;
  /** Where each connection's last written Instance record is kept for its live reports. */
  instanceRecords?: InstanceRecordCache;
  recordRepeat?(notice: Parameters<typeof recordRepeatedAgentProblem>[1]): Promise<boolean>;
  /** Offer to retry a turn refused for a quota narrower than the account (offerUsageLimitRecovery). */
  offerUsageLimitRetry?(input: UsageLimitRecovery): Promise<void>;
  /** Declaratively hand off a usage-limited Instance to @auto via collaborator reconcile (zero chat commands). */
  handoffUsageLimitedInstance?(input: {
    channelId: string;
    actorUserId: string;
    requestId: string;
    target: string;
    ordinal: number;
    instanceId: string;
    sourceMessageId: string;
  }): Promise<void>;
  /** The Run holds an open request of a Norn program (openNornRequests): the program hands that work on itself. */
  holdsNornRequest?(session: Readonly<AgentInstanceRuntimeSession>): Promise<boolean>;
  /** Update the original queued switch receipt in place and clear persisted wake choice. */
  settleQueuedControlSwitch?(input: {
    session: Readonly<AgentInstanceRuntimeSession>;
    message: Message<"agent_control_switch_applied">;
  }): Promise<void>;
  /** Single-writer `ChannelBlockDoHost` stream RPC port (defaults to `env.RELAY_PAGE_SESSION` in `fromEnv`). */
  blockStream?: {
    open(input: Parameters<typeof openLiveChannelBlockStream>[1]): ReturnType<typeof openLiveChannelBlockStream>;
    delta(input: Parameters<typeof deltaLiveChannelBlockStream>[1]): ReturnType<typeof deltaLiveChannelBlockStream>;
    close(input: Parameters<typeof closeLiveChannelBlockStream>[1]): ReturnType<typeof closeLiveChannelBlockStream>;
    abort(input: Parameters<typeof abortLiveChannelBlockStream>[1]): ReturnType<typeof abortLiveChannelBlockStream>;
  };
  /** Optional Hub version/channel identity returned on `agent_instance_connected`. */
  hubIdentity?: HubHandshakeIdentity;
  /** Grace window before a transient Agent WS disconnect aborts open block streams (0 aborts immediately). */
  disconnectStreamAbortGraceMs?: number;
}

export class PostgresAgentInstancePort implements AgentInstanceSocketBackend {
  static fromEnv(input: {
    env: Env;
    history: AgentChannelHistoryPort;
    signals: AgentInstanceRuntimeSignalsPort;
    scheduleBackground?: (task: Promise<unknown>) => void;
    runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> };
    /** The Run and Instance facts the socket reads and changes; PostgreSQL by default. */
    runtime?: AgentInstanceRuntime;
    /** Message authority commands; PostgreSQL by default. */
    messages?: RuntimeMessages;
    agentInbox?: PostgresAgentInstancePortDependencies["agentInbox"];
    instanceRecords?: InstanceRecordCache;
  }): PostgresAgentInstancePort {
    return new PostgresAgentInstancePort({
      authenticate: (token) => verifyAuthToken(token, input.env),
      readLaunchWatermark: ({ spaceId, runId }) => readRunLaunchContextWatermark(
        createPostgresAuthorityDatabase(input.env, {
          applicationName: "xmatrix-launch-context-watermark-read",
          statementTimeoutMs: 3_000,
          transactionTimeoutMs: 5_000,
          lockTimeoutMs: 1_000,
        }),
        { requestId: `launch-watermark-read:${runId}`.slice(0, 200), spaceId, runId },
      ).catch(() => undefined),
      messages: input.messages ?? runtimeMessages(
        input.env,
        input.scheduleBackground,
        input.runtimeSelf,
      ),
      runtime: input.runtime ?? {
        getRun: ({ runId, ownerUserId }) => runtimeRepository(input.env).getRun({
          requestId: crypto.randomUUID(), runId, actorUserId: ownerUserId }),
        transition: (command) => command.kind === "instance_presentation"
          ? recordInstancePresentation(input.env, {
            commandId: String(command.commandId), actorUserId: String(command.actorUserId),
            spaceId: String(command.spaceId), instanceId: String(command.instanceId),
            presentation: (command.presentation ?? null) as Record<string, unknown> | null,
            ...(typeof command.status === "string" ? { status: command.status } : {}),
            ...(command.ordering ? { ordering: command.ordering as {
              expectedVersion: number; runId: string; presenceSequence: number } } : {}),
            ...(typeof command.observeQuota === "boolean" ? { observeQuota: command.observeQuota } : {}),
            at: String(command.at) }).then(({ quotaWaitsReadyFor, ...recorded }) => {
            // The Instance's own reading cleared a refused summon's wait.
            if (quotaWaitsReadyFor) {
              const delivery = deliverQuotaWakes(input.env, quotaWaitsReadyFor).catch((error: unknown) =>
                console.warn("Quota wait delivery after an Instance reading failed", {
                  error: error instanceof Error ? error.message : String(error) }));
              input.scheduleBackground?.(delivery);
            }
            return recorded;
          })
          : runtimeRepository(input.env).mutate(command),
        holdUsageLimit: (hold) => holdRegistrationUsageLimit(input.env, hold),
        markResting: async ({ runId, channelId, ownerUserId, resting }) => {
          const marked = await runtimeRepository(input.env).markRunResting({ requestId: crypto.randomUUID(),
            actorUserId: ownerUserId, runId, channelId, resting, windowMs: INSTANCE_IDLE_SLEEP_MS });
          // A previous mark may have committed before its wake failed. Re-hand
          // the retained deadline to the coordinator on retry, without moving it.
          if (marked.idleSleepAt) await wakeAgentLaunchCoordinator(input.env, channelId, ["idleSleep"]);
          return marked;
        },
      },
      turnRetry: (session, message) => reportAgentTurnRetry(input.env, session, message),
      recordRepeat: (notice) => recordRepeatedAgentProblem(input.env, notice),
      offerUsageLimitRetry: (recovery) => offerUsageLimitRecovery(input.env, recovery),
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
            env: input.env,
            channelId: handoff.channelId,
            actorUserId: handoff.actorUserId,
            requestId: handoff.requestId,
          }),
        });
      },
      holdsNornRequest: async (session) => (await openNornRequests(input.env, { channelId: session.run.channelId,
        runId: session.principal.runId, instanceId: session.run.instanceId })).some(request => request.held),
      signedOutTurn: (session) => signedOutTurn(input.env, { runId: session.principal.runId,
        channelId: session.run.channelId, ownerUserId: session.principal.ownerUserId }),
      recordSignedOutTurn: (session) => runtimeRepository(input.env).recordRunSignedOutTurn({
        requestId: crypto.randomUUID(), runId: session.principal.runId,
        actorUserId: session.principal.ownerUserId, at: new Date().toISOString() }),
      settleQuestionnaire: (settle) => settleQuestionnaireInPlace(input.env, settle),
      agentInbox: input.agentInbox ?? {
        listPending: (request) => listPendingAgentInboxWakes(input.env, request),
        acknowledge: (request) => acknowledgeAgentInboxWake(input.env, request),
      },
      recordCommandResult: (record) => recordCommandResult(input.env, record),
      registerHarnessQuestion: (reg) => registerHarnessQuestionInNorn(input.env, reg),
      withdrawHarnessQuestion: (wd) => withdrawHarnessQuestionInNorn(input.env, wd),
      settleQueuedControlSwitch: async ({ session, message }) => {
        const consumed = await consumeActiveInstancePendingSwitch(input.env, {
          commandId: `product:settle-pending-${message.kind}:${message.switchRequestId}`.slice(0, 200),
          channelId: session.run.channelId,
          instanceId: session.run.instanceId,
          switchRequestId: message.switchRequestId,
          kind: message.kind,
          selected: message.selected,
        });
        if (!consumed) return;
        await patchCommandResultControls(input.env, {
          channelId: session.run.channelId,
          messageId: consumed.sourceMessageId,
          settlement: {
            target: consumed.target,
            kind: consumed.kind,
            selected: consumed.selected,
            current: message.current ?? consumed.previousValue,
            ...(message.error ? { error: message.error } : {}),
          },
        });
      },
      history: input.history,
      signals: input.signals,
      atomicInstanceConnect: true,
      ...(input.scheduleBackground ? { runInBackground: input.scheduleBackground } : {}),
      pullRequestOpened: (opened) => subscribeConversationToPullRequest(input.env, opened),
      observeAgentLaunchStage: (stage, outcome, durationMs) => recordAgentLaunchStage({
        env: input.env, stage, outcome, durationMs,
      }),
      invocationsChanged: (channelId) => publishChannelInvocationsChanged(input.env, channelId),
      // Unidirectional document integrity: instance ordinals project from runtime
      // invocation/presence state (`invocationsChanged`) without rewriting user bodies.
      ...(input.instanceRecords ? { instanceRecords: input.instanceRecords } : {}),
      blockStream: {
        open: (req) => openLiveChannelBlockStream(input.env, req),
        delta: (req) => deltaLiveChannelBlockStream(input.env, req),
        close: (req) => closeLiveChannelBlockStream(input.env, req),
        abort: (req) => abortLiveChannelBlockStream(input.env, req),
      },
      hubIdentity: resolveHubHandshakeIdentity(input.env),
      ...(input.env.RELAY_RUNTIME
        ? { runtimeCells: (ownerUserId: string) => relayRuntimeCellsForOwners(input.env, [ownerUserId]) }
        : {}),
    });
  }

  /** What each Instance's Run last reported about resting, so idle sleep is written only on a change. */
  private readonly restingByInstance = new Map<string, string>();

  /**
   * Start or withdraw a Run's idle sleep as its presence turns resting or
   * busy. Written only when the rest state or the runtime's own update time
   * changes, so a repeated presence costs nothing while a newly finished turn
   * re-arms a sleep the daemon declined. A failed write is forgotten so the
   * next presence tries again.
   */
  private async recordResting(session: Readonly<AgentInstanceRuntimeSession>, resting: boolean,
    runtimeUpdatedAt: number | undefined): Promise<void> {
    if (!this.dependencies.runtime.markResting) return;
    const key = `${session.run.runId}:${session.run.instanceId}`;
    const observed = `${resting}:${runtimeUpdatedAt ?? ""}`;
    if (this.restingByInstance.get(key) === observed) return;
    this.restingByInstance.set(key, observed);
    try {
      await this.dependencies.runtime.markResting({ runId: session.run.runId, channelId: session.run.channelId,
        ownerUserId: session.principal.ownerUserId, resting });
    } catch (error) {
      this.restingByInstance.delete(key);
      // A coordinator wake that answers retryable 503 (HUB-8V) is for the next
      // presence to retry; CaptureConsole must not open a Hub issue for it.
      // Never pass the Error object as a console argument (it becomes the event).
      if (error instanceof ControlError && error.retryable === true) {
        console.warn("Run rest state could not be recorded", {
          runId: session.run.runId,
          code: error.code,
          errorClass: error.constructor.name,
        });
        return;
      }
      // XMATRIX-HUB-G6: preserve the real exception, SQLSTATE, and bounded
      // database failure/lock-wait evidence instead of a synthetic console event.
      captureServerErrorDiagnostic("runtime.idle_sleep.record_resting", error, {
        runId: session.run.runId,
      });
    }
  }

  /** Last presentation persisted per Instance by this cell, to keep the write
   *  edge-triggered instead of firing on every presence update. */
  private readonly persistedPresentationDigests = new Map<string, string>();
  /** Active unrecovered stall notice per Instance so consecutive stalled turns edit one notice in place. */
  private readonly activeStallNotices = new Map<string, ActiveStalledTurnNotice>();

  readonly readDocumentWindows?: AgentInstanceSocketBackend["readDocumentWindows"];

  constructor(private readonly dependencies: PostgresAgentInstancePortDependencies) {
    this.readDocumentWindows = dependencies.history.readDocumentWindows;
    requireMethods(dependencies.history, ["join", "leave", "replay", "history"], "AgentChannelHistoryPort");
    requireMethods(dependencies.signals, ["publish"], "AgentInstanceRuntimeSignalsPort");
  }

  awaitControlResult(
    binding: AgentInstanceControlSwitchBinding,
    timeoutMs: number,
  ): Promise<AgentInstanceControlSwitchResult> {
    const await_ = this.dependencies.signals.awaitControlResult;
    if (!await_) {
      return Promise.reject(new Error("This Runtime signal composition cannot await control results"));
    }
    return await_.call(this.dependencies.signals, binding, timeoutMs);
  }

  async authenticate(message: AgentInstanceConnectMessage, admit?: (ownerUserId: string) => void): Promise<AgentInstanceAuthorityAuthentication> {
    const binding = await this.authenticationBinding(message.token, message, undefined, admit);
    const hubIdentity = this.dependencies.hubIdentity ?? resolveHubHandshakeIdentity();
    return {
      principal: binding.principal,
      run: binding.run,
      ...(binding.presentation ? { presentation: binding.presentation } : {}),
      connected: {
        type: "agent_instance_connected",
        agent: connectedAgent(
          binding.user,
          binding.principal,
          binding.run,
          message,
          binding.presentation,
        ),
        peers: [],
        ...(hubIdentity.hubVersion ? { hubVersion: hubIdentity.hubVersion } : {}),
        hubReleaseChannel: hubIdentity.hubReleaseChannel,
        hubCapabilities: [...AGENT_INSTANCE_HUB_CAPABILITIES],
      },
    };
  }

  async refresh(token: string, session: Readonly<AgentInstanceRuntimeSession>): Promise<AgentInstanceRunPrincipal> {
    return (await this.authenticationBinding(token, undefined, session)).principal;
  }

  async execute(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: PortMessage,
  ): Promise<AuthorityOutput> {
    assertBoundChannel(session, message);
    switch (message.type) {
      case "join_channel": {
        const result = await this.dependencies.history.join(session, message);
        await this.emitJoinBirthMetric(session, message, result);
        return result;
      }
      case "leave_channel": return this.dependencies.history.leave(session, message);
      case "replay_channel_history": {
        const result = await this.dependencies.history.replay(session, message);
        await this.emitReplayMetric(session, message, result);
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
        // The exact Agent host retains LLM traces. Human trace detail reads
        // call that host directly, so Runtime never stores or forwards them.
        if (message.eventType === "llm_trace") return undefined;
        return this.dependencies.signals.publish(session, message);
      case "agent_turn_retry": {
        if (!this.dependencies.turnRetry) throw new Error("Hub retry authority is unavailable");
        const decision = await this.dependencies.turnRetry(session, message);
        // A host hands Hub every failed turn and stays silent once Hub
        // answers. An error Hub does not retry is still Hub's to report: the
        // same turn failure a host would have sent, with the original error.
        if (message.action === "failed" && message.errorMessage && decision && "type" in decision &&
            decision.type === "agent_turn_retry_decision" && decision.action === "stop" && decision.reason === "ineligible") {
          const failure = turnFailureLifecycle(session.run.channelId, message.errorMessage);
          await this.dependencies.signals.publish(session, failure);
          await this.persistTurnFailureNotice(session, failure,
            await sha256Hex(`${message.operationId}\0${message.turnId}`));
        }
        return decision;
      }
      case "harness_question_closed": return this.withdrawQuestion(session, message);
      case "agent_parameter_control_result": return this.reportParameterControl(session, message);
      case "agent_control_switch_applied": return this.settleQueuedSwitch(session, message);
      case "agent_lifecycle": {
        const failure = classifiedTurnFailure(message);
        const published = await this.dependencies.signals.publish(session, failure);
        // A host names each failure by its requestId and repeats it on a
        // resend. One that names none is keyed by its whole error, so two
        // different errors never share a notice.
        await this.persistTurnFailureNotice(session, failure,
          await sha256Hex(failure.requestId ?? `${failure.reason ?? ""}\0${failure.detail ?? ""}`));
        return published;
      }
      case "presence_update": {
        // The transport merges this into the session after `execute` returns,
        // so resolve the next presentation here rather than reading a stale one.
        const output = await this.dependencies.signals.publish(session, message);
        const presentation = mergeAgentInstancePresentation(session.presentation, message);
        const status = isLiveAgentStatus(message.status) ? message.status : session.run.instanceStatus;
        const incomingUsage = Object.prototype.hasOwnProperty.call(message, "usage") ? message.usage : undefined;
        // Only frames that carry a fresh `provider_api` reading can update
        // account quota; status/activity/token-only frames skip quota binding
        // and pool-lock contention (HUB-FN / HUB-C9 / HUB-CE / HUB-FP).
        const observeQuota = Boolean(
          incomingUsage && typeof incomingUsage === "object" && incomingUsage.quotaSource === "provider_api",
        );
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
        if (resting && !wasResting) {
          await this.settleRunningEvaluationTraces(session);
        }
        if (
          previousRuntimeState?.status === "running"
          && nextRuntimeState?.status !== "running"
          && previousRuntimeState.issue?.kind !== "stalled"
        ) {
          this.activeStallNotices.delete(session.run.instanceId);
        }
        await this.noticeStalledTurn(session, previousRuntimeState, nextRuntimeState);
        return output;
      }
      default: return this.dependencies.signals.publish(session, message);
    }
  }

  /**
   * Give Instance presentation and runtime catalogs a durable home on its row.
   *
   * This exists because the two Agent send paths are not symmetric. A message
   * sent over this WebSocket stamps its header from `session.presentation` for
   * free, because it runs inside the cell that holds the session. The REST send
   * path runs in the Worker, holds no session, and could only learn the same
   * facts by calling this single global cell on every message. Writing the row
   * here lets the append transaction read its header from a row it already
   * locks. The modern Instance record also reads this row, so its runtime
   * commands, capabilities and workspace must survive alongside the header.
   *
   * `presence_update` is the only trigger. Registration is a fenced critical
   * path that reports its own failing phase, so a display-state write must not
   * be able to fail it; until the first presence update lands, the caller's own
   * overlay still carries the header.
   *
   * The live status (online, busy or idle) rides the same write. The row is
   * what a catalog snapshot, a page load and a reconnecting Web read, ordered
   * against live frames by its `updated_at`; a row that advanced that clock
   * while still saying `online` turned every busy Instance idle on the next
   * snapshot.
   *
   * The digest is per connection and deliberately not persisted: the connect
   * writes `online` to the row, so the replayed presence that follows every
   * reconnect, Hub deploy or not, must persist again.
   */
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
    // Routing reads provider observations from this Instance row. Message
    // headers intentionally omit usage, so their projection is insufficient
    // for persistence (and would deduplicate quota-only updates away).
    const canonical = sanitizeAgentInstancePresentation(presentation);
    // A connection whose machine is unreachable is shown offline until a later
    // checkpoint says the machine returned; its own status stays live.
    const shownOffline = this.machineReachable && !this.machineReachable(session) ? "machine_offline" : undefined;
    const snapshot: AgentInstanceDurablePresentation & { offlineReason?: "machine_offline" } = {
      ...normalizeAgentInstanceDurablePresentation(canonical),
      ...(shownOffline ? { offlineReason: shownOffline } : {}),
    };
    if (parametersReported && snapshot.parameters === undefined) snapshot.parameters = [];
    // Compact hibernation omits large catalogs; preserve their stored reading
    // unless this update explicitly reports a withdrawal.
    if (!canonical?.models?.length || !canonical.modelsObservedAt) {
      snapshot.models = catalogReported ? [] : undefined;
      snapshot.modelsObservedAt = undefined;
    }
    const liveStatus = isLiveAgentStatus(status) ? status : undefined;
    const digest = JSON.stringify([liveStatus ?? null, snapshot]);
    if (this.persistedPresentationDigests.get(instanceId) === digest) return;
    const at = new Date().toISOString();
    // The connection's revision orders this write; the row refuses a report a
    // newer one, or a newer connection, has overtaken.
    const { connectionVersion, presenceSequence, runId } = session.run;
    const ordering = connectionVersion !== undefined && presenceSequence !== undefined
      ? { expectedVersion: connectionVersion, runId, presenceSequence } : undefined;
    const written = await this.dependencies.runtime.transition({
      commandId: runtimeCommandId("agent-instance-presentation", `${instanceId}:${at}`),
      kind: "instance_presentation",
      actorUserId: session.principal.ownerUserId,
      spaceId: session.principal.spaceId,
      channelId: session.principal.channelId,
      instanceId,
      presentation: snapshot,
      ...(liveStatus ? { status: liveStatus } : {}),
      ...(ordering ? { ordering } : {}),
      ...(observeQuota ? {} : { observeQuota: false }),
      at,
    });
    // A refused report wrote nothing: the next one tries the same content again.
    if (written.recorded !== false) this.persistedPresentationDigests.set(instanceId, digest);
    if (written.record) this.dependencies.instanceRecords?.remember(parseInstanceRecord(written.record));
  }

  private machineReachable?: (session: Readonly<AgentInstanceRuntimeSession>) => boolean;
  private publishBlockState?: (frame: HumanChannelBlockStateMessage) => void;
  private forgetBlockState?: (channelId: string, blockId: string) => void;
  /** Active open block streams per Instance (`instanceId -> Map<blockId, TrackedAgentBlockStream>`) for reconnect/eviction self-healing and cleanup. */
  private readonly activeBlockStreams = new Map<string, Map<string, TrackedAgentBlockStream>>();
  /** Highest published `liveRev` per `blockId` so a reopened DO strictly dominates prior viewer state. */
  private readonly lastBlockStreamLiveRev = new Map<string, number>();
  /** Pending disconnect abort timers cancelled immediately when the same Instance reconnects or sends a stream frame. */
  private readonly pendingDisconnectStreamAborts = new Map<string, { timer: ReturnType<typeof setTimeout>; resolve: () => void }>();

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
    // Only machine reachability changed; cached usage must not trigger
    // quota-binding reads or registration quota pool locks across every live socket.
    await this.persistInstancePresentation(session, session.presentation, false, false, session.run.instanceStatus, false);
  }

  async disconnected(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    // Drop this connection's ephemeral state before awaiting the database. A
    // successor may register while its predecessor's offline CAS is in flight.
    this.persistedPresentationDigests.delete(session.run.instanceId);
    this.activeStallNotices.delete(session.run.instanceId);
    await this.scheduleOrAbortBlockStreamsOnDisconnect(session.run.instanceId);
    await this.settleRunningEvaluationTraces(session);
    await this.dependencies.signals.disconnected?.(session);
    let lastOfflineError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await this.persistTransportOffline(session);
        lastOfflineError = undefined;
        break;
      } catch (error) {
        if (isExpectedTransportOfflineFenceError(error)) {
          // Expected CAS fencing outcome (XMATRIX-HUB-K9): a successor
          // connection, unregister, stop, sleep, or delete already advanced or
          // removed the Instance row. Never retry or report to Sentry.
          lastOfflineError = undefined;
          break;
        }
        lastOfflineError = error;
        // Retry once on transient transport/PG failure; version-fenced commandId
        // guarantees idempotency and never overwrites a live successor connection.
        if (attempt === 0 && shouldRetryTransportOfflineError(error)) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          continue;
        }
        break;
      }
    }
    if (lastOfflineError !== undefined) {
      captureServerErrorDiagnostic("agent.transport_offline_persist", lastOfflineError, {
        instanceId: session.run.instanceId,
        connectionVersion: session.run.connectionVersion,
      });
    }
  }

  private async persistTransportOffline(
    session: Readonly<AgentInstanceRuntimeSession>,
  ): Promise<void> {
    // Never borrow the current row's version: it may belong to a successor.
    // Attachments predating connection fencing only clear ephemeral presence;
    // their next authenticated connect obtains a durable connection version.
    const expectedVersion = session.run.connectionVersion;
    if (expectedVersion === undefined) return;
    await this.dependencies.runtime.transition(agentInstancePresenceCommand({
      atomicInstanceConnect: false,
      commandId: runtimeVersionedCommandId(
        "agent-transport-offline",
        session.run.instanceId,
        expectedVersion,
      ),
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
    // Presentation is deliberately not written here. Registration is a fenced
    // critical path that reports its own failing phase, and a display-state
    // write has no business being able to fail it or to slow it by a round
    // trip. The first presence update persists it instead, so forget what an
    // earlier connection of this Instance wrote: the connect reset the row.
    this.persistedPresentationDigests.delete(session.run.instanceId);
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    await this.dependencies.signals.connected?.(session, deliver);
    if (!this.dependencies.agentInbox) return;
    try {
      // Acks can arrive while replaying. Keyset pagination keeps later work
      // and questionnaire answers reachable even after a long disconnect.
      const limit = 100;
      let afterInboxId: string | undefined;
      for (;;) {
        const pending = await this.dependencies.agentInbox.listPending({
          spaceId: session.principal.spaceId,
          channelId: session.run.channelId,
          instanceId: session.run.instanceId,
          requestId: `agent-inbox-replay:${session.run.instanceId}`.slice(0, 200),
          limit, afterInboxId,
        });
        for (const entry of pending) {
          if (entry.channelId !== session.run.channelId) continue;
          const frame = inboxDelivery(agentInboxFrame(entry), session.clientCapabilities, session);
          if (frame) await deliver(frame);
        }
        if (pending.length < limit || pending.at(-1)?.inboxId === afterInboxId) break;
        afterInboxId = pending.at(-1)?.inboxId;
      }
    } catch (error) {
      console.warn("Agent Inbox pending wake replay on connect failed", {
        instanceId: session.run.instanceId,
        channelId: session.run.channelId,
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
    let user: AuthUser;
    try {
      user = await this.dependencies.authenticate(token);
    } catch (error) {
      // A refused credential, typically a run token that expired while its
      // daemon could not refresh it, is the client's state to fix. Anything
      // else (a key read failing) stays the failure it is.
      if (error instanceof InvalidAuthTokenError) throw new RuntimeClientOperationError("agent_run_credential_invalid");
      throw error;
    }
    if (!user.agentRun) throw new RuntimeClientOperationError("agent_run_credential_required");
    const principal = runPrincipal(user.agentRun);
    // A socket in a cell not its owner's is refused before it claims the Instance.
    admit?.(principal.ownerUserId);
    const response = await queryAgentInstanceRun(this.dependencies.runtime, {
      runId: principal.runId,
      ownerUserId: principal.ownerUserId,
    });
    const value = recordValue(response.run, "run");
    const metadata = recordValue(value.metadata, "run.metadata");
    liveRunStatus(value.status);
    const wasStarting = value.status === "starting";
    const runCreatedAt = typeof value.createdAt === "string" && Number.isFinite(Date.parse(value.createdAt))
      ? value.createdAt
      : undefined;
    const snapshotMismatch = liveRunAdmissionMismatches(snapshotLiveRunFromProductGateway(value), principal,
      LIVE_RUN_ROUTED_FIELDS)[0];
    if (snapshotMismatch) {
      // liveRunStatus already rejected status; all remaining labels are fixed fields.
      throw new RuntimeClientOperationError("agent_run_binding_mismatch", {
        source: "authority_snapshot", field: snapshotMismatch as typeof LIVE_RUN_ROUTED_FIELDS[number] });
    }
    // Every PostgreSQL handshake claims its own version before becoming live,
    // including a reconnect that races the predecessor's offline write.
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
    if (
      connectMessage &&
      (this.dependencies.atomicInstanceConnect || instanceStatus === "offline") &&
      (value.status === "starting" || value.status === "running") &&
      typeof value.instanceId === "string" &&
      value.instanceId.trim()
    ) {
      const expectedVersion = requiredNonnegativeInteger(value.instanceVersion, "run.instanceVersion");
      const connectStarted = performance.now();
      try {
        const connected = await this.dependencies.runtime.transition(agentInstancePresenceCommand({
          atomicInstanceConnect: this.dependencies.atomicInstanceConnect === true,
          commandId: this.dependencies.atomicInstanceConnect
            ? runtimeCommandId("agent-connect", crypto.randomUUID())
            : runtimeVersionedCommandId("agent-presence", value.instanceId, expectedVersion),
          principal,
          instanceId: value.instanceId.trim(),
          expectedVersion,
          at: new Date().toISOString(),
        }));
        connectionVersion = requiredNonnegativeInteger(connected.entityVersion, "connect.entityVersion");
        if (connectionVersion < 1) throw new Error("Agent connection version is invalid");
        if (this.dependencies.atomicInstanceConnect) this.dependencies.observeAgentLaunchStage?.(
          "instance_connect", "ok", performance.now() - connectStarted);
        // Connected is the summon's next step: its chip reads it now, and its
        // birthplace declaration binds `:N` in place (idempotent on reconnects).
        const connectedChannelId = typeof value.channelId === "string" ? value.channelId : undefined;
        const pushed = connectedChannelId ? this.dependencies.invocationsChanged?.(connectedChannelId) : undefined;
        if (pushed) this.dependencies.runInBackground?.(pushed);
      } catch (error) {
        if (this.dependencies.atomicInstanceConnect) this.dependencies.observeAgentLaunchStage?.(
          "instance_connect", "error", performance.now() - connectStarted);
        if (error instanceof ControlError) {
          if (error.code === "agent_run_not_live") {
            throw new RuntimeClientOperationError("agent_run_not_live");
          }
          if (error.code === "agent_instance_not_live") {
            throw new RuntimeClientOperationError("agent_instance_not_live");
          }
          // Explicit authority refusals (4xx other than a version/state conflict
          // race) must never be masked by reading back the previous live row.
          if (error.status >= 400 && error.status < 500 && error.code !== "conflict") {
            throw error;
          }
        }
        const retry = await queryAgentInstanceRun(this.dependencies.runtime, {
          runId: principal.runId,
          ownerUserId: principal.ownerUserId,
        });
        const recovered = recordValue(retry.run, "run");
        if (recovered.status !== "starting" && recovered.status !== "running") {
          throw new RuntimeClientOperationError("agent_run_not_live");
        }
        const recoveredStatus = recovered.instanceStatus;
        const recoveredVersion = recovered.instanceVersion;
        if (
          recovered.instanceId === value.instanceId &&
          isLiveAgentStatus(recoveredStatus) &&
          Number.isSafeInteger(recoveredVersion) &&
          Number(recoveredVersion) >= (this.dependencies.atomicInstanceConnect ? expectedVersion + 1 : 1)
        ) {
          instanceStatus = recoveredStatus;
          connectionVersion = Number(recoveredVersion);
          if (this.dependencies.atomicInstanceConnect) value.status = "running";
        } else {
          throw error;
        }
      }
      instanceStatus = "online";
      if (this.dependencies.atomicInstanceConnect) value.status = "running";
    }
    const channelInstanceId = value.channelInstanceId === undefined || value.channelInstanceId === null
      ? undefined
      : String(value.channelInstanceId).trim() || undefined;
    const cwd = typeof metadata.cwd === "string" && metadata.cwd.trim()
      ? metadata.cwd.trim()
      : typeof metadata.canonicalCwd === "string" && metadata.canonicalCwd.trim()
        ? metadata.canonicalCwd.trim()
        : undefined;
    let initialJoinWatermark = connectMessage && wasStarting
      ? sanitizeRunLaunchContextWatermark(metadata.launchContextWatermark)
      : undefined;
    if (
      connectMessage &&
      wasStarting &&
      !initialJoinWatermark &&
      !connectMessage.joinChannel?.editedAfter &&
      this.dependencies.readLaunchWatermark
    ) {
      const stored = await this.dependencies.readLaunchWatermark({
        spaceId: principal.spaceId,
        runId: principal.runId,
      }).catch(() => undefined);
      initialJoinWatermark = sanitizeRunLaunchContextWatermark(stored);
    }
    const initialJoinSince = connectMessage && wasStarting
      ? (initialJoinWatermark?.snapshotAt ?? runCreatedAt)
      : undefined;
    const run: AgentInstanceAuthorityRunBinding = {
      runId: requiredString(value.runId ?? value.id, "run.runId"),
      // A Run acts as its Instance.
      agentId: requiredString(value.instanceId, "run.instanceId"),
      instanceId: requiredString(value.instanceId, "run.instanceId"),
      executionKey: requiredString(metadata.executionKey, "run.metadata.executionKey"),
      channelId: requiredString(value.channelId, "run.channelId"),
      machineId: requiredString(metadata.machineId, "run.metadata.machineId"),
      hostId: typeof metadata.hostId === "string" ? metadata.hostId : "",
      status: liveRunStatus(value.status),
      instanceStatus: liveInstanceStatus(instanceStatus),
      ...(connectionVersion !== undefined ? { connectionVersion } : {}),
      // A refresh keeps its connection, and so its count of reports.
      ...(refreshSession?.run.presenceSequence !== undefined &&
          refreshSession.run.connectionVersion === connectionVersion
        ? { presenceSequence: refreshSession.run.presenceSequence } : {}),
      ...(channelInstanceId ? { channelInstanceId } : {}),
      ...(cwd ? { cwd } : {}),
      ...(typeof metadata.remoteRepo === "string" && repoSummonReference(metadata.remoteRepo)
        ? { repository: repoSummonReference(metadata.remoteRepo) } : {}),
      ...(initialJoinSince ? { initialJoinSince } : {}),
      ...(initialJoinWatermark ? { initialJoinWatermark } : {}),
    };
    const bindingMismatch = run.runId !== principal.runId ? "runId"
      : liveRunAdmissionMismatches(run, principal, LIVE_RUN_ROUTED_FIELDS)[0];
    if (bindingMismatch) {
      throw new RuntimeClientOperationError("agent_run_binding_mismatch", {
        source: "authority_binding", field: bindingMismatch as "runId" | typeof LIVE_RUN_ROUTED_FIELDS[number] });
    }
    const presentation = connectMessage
      ? initialAgentInstancePresentation({
          message: connectMessage,
          runMetadata: metadata,
          workspace: value.workspace,
        })
      : undefined;
    return { user, principal, run, presentation };
  }

  /**
   * A fact the Hub states in the Instance's Channel, replying to what it is
   * about: shown as xMatrix under the owner, of its own kind so it is nobody's
   * speech, and keyed so a resent report posts nothing new.
   */
  /** Best-effort settlement of `status = 'running'` evaluation traces owned by this Instance on idle/disconnect (survives DO hibernation with zero in-memory WeakSet state). */
  private async settleRunningEvaluationTraces(
    session: Readonly<AgentInstanceRuntimeSession>,
  ): Promise<void> {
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

  /** A turn the host reports stalled is said in its Channel, once per stall episode (edited in place if consecutive turns stall). */
  private async noticeStalledTurn(session: Readonly<AgentInstanceRuntimeSession>,
    previous: AgentRuntimeState | undefined, next: AgentRuntimeState | undefined): Promise<void> {
    const channelInstanceId = session.run.channelInstanceId;
    const activeNotice = this.activeStallNotices.get(session.run.instanceId);
    const notice = stalledTurnNotice({ previous, next, channelId: session.run.channelId,
      instanceId: session.run.instanceId, now: Date.now(),
      address: `@${session.principal.agentName}${channelInstanceId ? `:${channelInstanceId}` : ""}`,
      activeNotice });
    if (!notice || !next?.issue) return;
    const appMetadata = {
      source: "turn_stalled",
      instanceId: session.run.instanceId,
      address: notice.address,
      stalledSinceMillis: notice.sinceMillis,
      stalledMinutes: notice.minutes,
      stalledTurns: notice.stalledTurns,
    };
    try {
      if (notice.updateNoticeId && this.dependencies.messages.updateSystemNotice) {
        const updated = await this.dependencies.messages.updateSystemNotice({
          commandId: runtimeCommandId("turn-stalled-update", notice.key),
          channelId: session.run.channelId,
          messageId: notice.updateNoticeId,
          principal: { kind: "user", id: session.principal.ownerUserId },
          source: "turn_stalled",
          instanceId: session.run.instanceId,
          body: notice.body,
          appMetadata,
        });
        if (updated !== null) {
          this.activeStallNotices.set(session.run.instanceId, {
            noticeId: notice.updateNoticeId,
            channelId: session.run.channelId,
            firstSinceMillis: notice.sinceMillis,
            lastSinceMillis: next.issue.sinceMillis,
            lastReplyToMessageId: notice.replyToMessageId,
            stalledTurns: notice.stalledTurns,
            body: notice.body,
            appMetadata,
          });
          return;
        }
      }
      const noticeId = runtimeCommandId("turn-stalled", notice.key);
      const ownerUserId = session.principal.ownerUserId;
      const appendStalled = (replyToMessageId: string | undefined) => this.dependencies.messages.append({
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
        if (!(error instanceof RuntimeAuthorityOperationError && error.committedIdentityConflict)) throw error;
      });
      // The turn's message may have been recalled or deleted before the notice:
      // the authority then refuses that reply target. Say the fact without one.
      await appendNoticeWithReplyFallback(appendStalled, notice.replyToMessageId, (error) =>
        error instanceof RuntimeAuthorityOperationError && error.status === 400 &&
        error.authorityCode === "invalid_reply_target");
      this.activeStallNotices.set(session.run.instanceId, {
        noticeId,
        channelId: session.run.channelId,
        firstSinceMillis: notice.sinceMillis,
        lastSinceMillis: next.issue.sinceMillis,
        lastReplyToMessageId: notice.replyToMessageId,
        stalledTurns: notice.stalledTurns,
        body: notice.body,
        appMetadata,
      });
    } catch (error) {
      // Saying it is best-effort: presence itself has already been applied.
      console.error("Stalled turn notice could not be posted", error);
    }
  }

  /**
   * Settles an active stalled-turn notice in place (`xmatrixStallRecoveredAt`)
   * once the Instance produces real document progress, so recovered stall blocks
   * fold away durably across all readers rather than lingering as raw tombstones.
   */
  private async recoverActiveStallNotice(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    const active = this.activeStallNotices.get(session.run.instanceId);
    if (!active) return;
    this.activeStallNotices.delete(session.run.instanceId);
    if (!this.dependencies.messages.updateSystemNotice || !active.body || !active.appMetadata) return;
    const recoveredAt = new Date().toISOString();
    await this.dependencies.messages.updateSystemNotice({
      commandId: runtimeCommandId("turn-stalled-recovered", `${active.noticeId}:${recoveredAt}`),
      channelId: active.channelId,
      messageId: active.noticeId,
      principal: { kind: "user", id: session.principal.ownerUserId },
      source: "turn_stalled",
      instanceId: session.run.instanceId,
      body: active.body,
      appMetadata: { ...active.appMetadata, xmatrixStallRecoveredAt: recoveredAt },
    }).catch(() => undefined);
  }

  /**
   * The asking Instance's harness withdrew a card's question. Hub settles the
   * card in place (only this Instance's own), ending its wait and updating the
   * card's `questionnaireState` / Norn resolution without appending any extra
   * document message row; an answer sent later is refused with the reason.
   */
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
    const interrupted = message.reason === "interrupted";
    await this.dependencies.settleQuestionnaire({
      channelId,
      messageId: cardMessageId,
      settlement: { state: "cancelled", ...(interrupted ? { reason: "interrupted" } : {}) },
      askedByInstanceId: session.run.instanceId,
    });
    if (this.dependencies.withdrawHarnessQuestion) {
      await this.dependencies.withdrawHarnessQuestion({
        channelId, cardMessageId, instanceId: session.run.instanceId,
      }).catch(() => undefined);
    }
    // The host keeps this report until Hub answers it under its requestId.
    return message.requestId
      ? { type: "pong", requestId: message.requestId, ts: new Date().toISOString() } : undefined;
  }

  private async settleQueuedSwitch(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_control_switch_applied">,
  ): Promise<AuthorityOutput> {
    if (typeof message.switchRequestId !== "string" || !message.switchRequestId.trim() ||
        (message.kind !== "model" && message.kind !== "effort") ||
        typeof message.selected !== "string" || !message.selected.trim()) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    await this.dependencies.settleQueuedControlSwitch?.({ session, message });
    return message.requestId
      ? { type: "pong", requestId: message.requestId, ts: new Date().toISOString() }
      : undefined;
  }

  /**
   * The Instance applied (or refused) a `/config` or `/fast` control and
   * reported what it did. Hub records the outcome in place on the source
   * command block (`recordCommandResult`) rather than appending a new message.
   */
  private async reportParameterControl(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_parameter_control_result">,
  ): Promise<AuthorityOutput> {
    if (message.channelId !== session.run.channelId || typeof message.sourceMessageId !== "string" ||
        !message.sourceMessageId.trim() || message.sourceMessageId.length > 300) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    const label = `${session.principal.agentName}${session.run.channelInstanceId ? `:${session.run.channelInstanceId}` : ""}`;
    await this.dependencies.recordCommandResult?.({
      channelId: session.run.channelId,
      spaceId: session.principal.spaceId,
      messageId: message.sourceMessageId.trim(),
      key: `parameter-control:${session.run.instanceId}`.slice(0, 120),
      entry: {
        note: {
          text: parameterControlNotice(label, message),
          code: "parameter_control",
        },
      },
    });
    return undefined;
  }

  private async persistTurnFailureNotice(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_lifecycle">,
    noticeId: string | undefined,
  ): Promise<void> {
    if (!shouldPersistAgentTurnFailureNotice(message)) return;
    // A program that refused the turn as signed out is named with its sign-in,
    // and with the summon to send again when the Run never answered it.
    // An unreadable registration still posts the failure, as written.
    const refused = message.reason === AGENT_SIGNED_OUT_LIFECYCLE_REASON && this.dependencies.signedOutTurn
      ? await this.dependencies.signedOutTurn(session).catch((error: unknown) => {
        console.error("Signed-out harness could not be read for the turn-failure notice", error);
        return undefined;
      }) : undefined;
    // A plain failed turn whose provider refused the program's own credential
    // (DeepSeek's missing or rejected API key) is shown as the program wrote
    // it, and routing reads it as a signed-out turn: `@auto` takes the next
    // Agent until this one replies or its machine next reports it ready.
    const credentialRefused = message.reason === AGENT_TURN_FAILURE_LIFECYCLE_REASON &&
      isHarnessCredentialRefusalError(message.detail);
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
    // Held before the notice commits: the notice wakes the Channel's resting
    // Instances, and those of this used-up registration must read it held.
    const limit = usageLimited ? await this.holdUsageLimitedInstance(session, message, command.messageId) : undefined;
    // An account-level handoff is a control operation with its own identity.
    if ((!usageLimited || limit?.usedUp === "scope" || limit?.usedUp === "unresolved") &&
        await this.dependencies.recordRepeat?.({ ownerUserId: session.principal.ownerUserId, command: command.payload })) return;
    try {
      await this.dependencies.messages.append(command.payload, {
        actorUserId: session.principal.ownerUserId,
      });
    } catch (error) {
      // A replayed failure finds its notice already posted. The handoff after
      // it may not have committed before Hub was interrupted, so a replay
      // continues to it; its own ids make the repeat change nothing.
      if (!(error instanceof RuntimeAuthorityOperationError && error.committedIdentityConflict)) {
        console.error("Agent turn-failure notice could not be committed", error);
        return;
      }
    }
    if (!usageLimited) return;
    // A used-up account (or one a daemon that predates scopes reports) moves
    // the work to another harness; a used-up model, or a limit no window
    // explains, waits on this one for a quota retry its owner chooses.
    if (limit?.usedUp === "scope" || limit?.usedUp === "unresolved") {
      await this.offerUsageLimitRetry(session, command.messageId, limit);
    } else {
      const target = usageLimitHandoffTarget(session.principal.agentName, session.run.channelInstanceId);
      const holdsNorn = await this.holdsNornRequest(session);
      if (target && !holdsNorn) {
        await this.handOffUsageLimitedInstance(session, command.messageId, target);
      }
    }
  }

  /**
   * A turn was refused for its provider usage limit. What it used up (the
   * daemon's `quotaScope`) and the complete reading the daemon told it from
   * are recorded together: a used-up account holds the pool until the reset,
   * then xMatrix triggers declarative collaborator handoff reconciliation on
   * behalf of the owner to pick the successor on any machine. The committed
   * turn-failure notice keys both, so a replayed lifecycle signal repeats
   * neither.
   */
  private async holdUsageLimitedInstance(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_lifecycle">,
    sourceMessageId: string,
  ): Promise<RegistrationUsageLimit | undefined> {
    const ids = await usageLimitHandoffIds(sourceMessageId);
    const billingRefusal = isAccountBillingRefusalError(message.detail);
    const scopedBillingRefusal = billingRefusal && isScopedBillingRefusalError(message.detail);
    const explicitScope = typeof message.quotaScope === "string" ? message.quotaScope.slice(0, 64) : undefined;
    const quotaScopeReason = typeof message.quotaScopeReason === "string"
      ? message.quotaScopeReason.slice(0, 64) : undefined;
    const inferredScope = !explicitScope && scopedBillingRefusal
      ? agentModelEntry(session.presentation?.models, session.presentation?.model)?.quotaScopes
          ?.map(scope => scope.trim()).find(Boolean)?.slice(0, 64)
      : undefined;
    const quotaScope = explicitScope ?? inferredScope;
    try {
      return await this.dependencies.runtime.holdUsageLimit({
        commandId: ids.commandId,
        actorUserId: session.principal.ownerUserId,
        channelId: session.run.channelId,
        sourceInstanceId: session.run.instanceId,
        ...(typeof message.resetsAt === "string" ? { resetsAt: message.resetsAt.slice(0, 64) } : {}),
        ...(quotaScope ? { quotaScope } : {}),
        ...(quotaScopeReason ? { quotaScopeReason } : {}),
        ...(message.usage && typeof message.usage === "object" ? { usage: message.usage } : {}),
        ...(billingRefusal ? { billingRefusal: true } : {}),
        ...(scopedBillingRefusal ? { scopedBillingRefusal: true } : {}),
      });
    } catch (error) {
      console.error("Agent usage limit could not be recorded", error);
      return undefined;
    }
  }

  private async holdsNornRequest(session: Readonly<AgentInstanceRuntimeSession>): Promise<boolean> {
    return await this.dependencies.holdsNornRequest?.(session).catch((error: unknown) => {
      console.error("Norn requests of a usage-limited Run could not be read", error);
      return false;
    }) ?? false;
  }

  /** The turn used up a quota narrower than the account: offer to retry it on
   * this harness once the model it ran has quota again. The retry waits on
   * that model (`QuotaRetryModel`), so it never resumes onto it used up. */
  private async offerUsageLimitRetry(
    session: Readonly<AgentInstanceRuntimeSession>,
    sourceMessageId: string,
    limit: Exclude<RegistrationUsageLimit, { usedUp: "account" }>,
  ): Promise<void> {
    if (!this.dependencies.offerUsageLimitRetry) return;
    const presentation = session.presentation;
    const model = presentation?.model ?? "";
    const row = presentation?.models?.find(entry => entry.model === model || entry.id === model);
    const sourceAddress = session.run.channelInstanceId
      ? `@${session.principal.agentName}:${session.run.channelInstanceId}` : `@${session.principal.agentName}`;
    try {
      await this.dependencies.offerUsageLimitRetry({
        channelId: session.run.channelId,
        actorUserId: session.principal.ownerUserId,
        sourceMessageId,
        sourceMention: sourceAddress,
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
      if (error instanceof RuntimeAuthorityOperationError && error.committedIdentityConflict) return;
      console.error("Agent usage-limit handoff could not be reconciled", error);
    }
  }

  private async appendMessage(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"channel_message">,
  ): Promise<AgentInstanceServerMessage> {
    assertAgentAppendEnvelope(message);
    const appMetadata: Record<string, unknown> = {
      ...callerMessageMetadata(message.metadata),
      ...(message.appMentions?.length ? { appMentions: message.appMentions } : {}),
    };
    if (appMetadata.kind === HARNESS_QUESTIONNAIRE_KIND) {
      appMetadata.xmatrixQuestionnaireInstanceId = session.run.instanceId;
    }
    const messageId = runtimeCommandId("message", message.requestId);
    if (appMetadata.kind === HARNESS_QUESTIONNAIRE_KIND && this.dependencies.registerHarnessQuestion) {
      const requestKey = typeof appMetadata.requestKey === "string" && appMetadata.requestKey.trim()
        ? appMetadata.requestKey.trim() : undefined;
      const presentation = normalizeNornCardPresentation({ questions: appMetadata.questions });
      if (requestKey && presentation?.questions?.length) {
        const nornCard = await this.dependencies.registerHarnessQuestion({
          channelId: message.channelId,
          cardMessageId: messageId,
          ownerUserId: session.principal.ownerUserId,
          instanceId: session.run.instanceId,
          agentName: session.principal.agentName,
          ...(typeof appMetadata.harness === "string" ? { harness: appMetadata.harness } : {}),
          ...(typeof appMetadata.source === "string" ? { source: appMetadata.source } : {}),
          requestKey,
          questions: presentation.questions,
        }).catch(() => undefined);
        if (nornCard) appMetadata.nornRequest = nornCard;
      }
    }
    const residual = {
      ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}),
      ...(Object.keys(appMetadata).length > 0 ? { appMetadata } : {}),
    };
    return this.appendAsRun(session, message.requestId, {
      messageId,
      commandPrefix: "agent-append",
      channelId: message.channelId,
      body: message.body,
      ...(Object.keys(residual).length > 0 ? { residual } : {}),
      // A harness question parks the Run's turn until its owner answers the card.
      ...(appMetadata.kind === HARNESS_QUESTIONNAIRE_KIND ? { waitsOnUserIds: [session.principal.ownerUserId] } : {}),
    });
  }

  /**
   * One fact the Run's runtime observed about its own work, kept in the
   * timeline as an activity entry (docs/design/conversation-activity.md §3.2).
   * The Hub validates the report and writes the body and metadata itself, so
   * a caller can never mint an activity entry through message metadata.
   */
  private async appendActivity(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"channel_activity">,
  ): Promise<AgentInstanceServerMessage> {
    const allowed = new Set(["activity", "afterMessageId", "channelId", "messageId", "requestId", "type", "underMessageId"]);
    if (Object.keys(message).some((field) => !allowed.has(field))) {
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
      const evaluationId = activity.evaluationId ?? clientMessageId ?? messageId;
      const turnId = activity.turnId ?? clientMessageId ?? messageId;
      const subjectBlockId = activity.subjectBlockId
        ?? explicitUnderMessageId
        ?? explicitAfterMessageId
        ?? null;
      const actorName = session.run.channelInstanceId
        ? `${session.principal.agentName}:${session.run.channelInstanceId}`
        : session.principal.agentName;
      await this.dependencies.messages.upsertEvaluationTrace({
        commandId: runtimeCommandId("agent-eval-trace", message.requestId),
        channelId: message.channelId,
        evaluationId,
        subjectBlockId,
        actorInstanceId: session.run.instanceId,
        actorName,
        principal: { kind: "agent", id: session.principal.agentId },
        turn: {
          turnId,
          startedAt: activity.startedAt,
          endedAt: activity.endedAt,
          steps: activity.steps,
          ...(activity.inProgress ? { inProgress: true as const } : {}),
        },
      });
      if (activity.steps.length > 0) {
        await this.recoverActiveStallNotice(session);
      }
      return {
        type: "channel_message_dispatched",
        requestId: message.requestId,
        messageId,
        channelId: message.channelId,
        recipients: [],
      };
    }
    if (activity.kind === "work" && clientMessageId && this.dependencies.messages.updateWorkActivity) {
      const updated = await this.dependencies.messages.updateWorkActivity({
        commandId: runtimeCommandId("agent-activity-update", message.requestId),
        channelId: message.channelId,
        messageId: clientMessageId,
        principal: { kind: "agent", id: session.principal.agentId,
          writeProof: { runId: session.principal.runId, instanceId: session.run.instanceId, executionKey: session.principal.executionKey } },
        activity,
      });
      if (updated !== null) {
        requiredNonnegativeInteger(updated.sequence, "update-work-activity.sequence");
        return {
          type: "channel_message_dispatched",
          requestId: message.requestId,
          messageId: clientMessageId,
          channelId: message.channelId,
          recipients: [],
        };
      }
    }
    const runtimeState = session.presentation?.runtimeState;
    const inferredAfterMessageId = (activity.kind === "work" || activity.kind === "pull_request")
      && explicitAfterMessageId === undefined
      && explicitUnderMessageId === undefined
      && (runtimeState?.activeChannelId === undefined || runtimeState.activeChannelId === message.channelId)
      ? runtimeState?.activeMessageId
      : undefined;
    const effectiveAfterMessageId = explicitAfterMessageId ?? inferredAfterMessageId;
    const baseAppendInput = {
      messageId,
      commandPrefix: "agent-activity",
      channelId: message.channelId,
      body: channelActivityLine(activity),
      messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND,
      residual: {
        appMetadata: { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: activity },
        ...(effectiveAfterMessageId ? { afterMessageId: effectiveAfterMessageId } : {}),
      },
      ...(effectiveAfterMessageId ? { afterMessageId: effectiveAfterMessageId } : {}),
      ...(explicitUnderMessageId ? { underMessageId: explicitUnderMessageId } : {}),
    };
    let appended: AgentInstanceServerMessage;
    try {
      appended = await this.appendAsRun(session, message.requestId, baseAppendInput);
    } catch (error) {
      if (
        inferredAfterMessageId !== undefined
        && error instanceof RuntimeAuthorityOperationError
        && error.authorityCode === "invalid_position_target"
      ) {
        appended = await this.appendAsRun(session, message.requestId, {
          messageId,
          commandPrefix: "agent-activity",
          channelId: message.channelId,
          body: channelActivityLine(activity),
          messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND,
          residual: {
            appMetadata: { xmatrixProvenance: CHANNEL_ACTIVITY_PROVENANCE, xmatrixActivity: activity },
          },
        });
      } else {
        throw error;
      }
    }
    if (activity.kind === "pull_request" && this.dependencies.pullRequestOpened) {
      /* The entry is recorded either way; a subscription that cannot be made is logged, not refused. */
      const prAnchorUnder = explicitUnderMessageId ?? effectiveAfterMessageId;
      const subscribed = this.dependencies.pullRequestOpened({ spaceId: session.principal.spaceId,
        channelId: message.channelId, ownerUserId: session.principal.ownerUserId,
        repository: activity.repository, number: activity.number, commandId: messageId,
        subscriberInstanceId: session.run.instanceId,
        ...(prAnchorUnder ? { underMessageId: prAnchorUnder } : {}),
      }).catch((error: unknown) => {
        reportPullRequestSubscriptionFailure("subscribe", error);
      });
      if (this.dependencies.runInBackground) this.dependencies.runInBackground(subscribed);
      else await subscribed;
    }
    return appended;
  }

  /** Append as this exact Run; the Authority derives identity from its proof. */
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
    // Only reviewed runtime-presentation fields cross this boundary. The
    // receiving Authority derives stable Profile and Instance identity from
    // the principal and exact Run proof.
    const senderSnapshot = agentMessagePresentation(session.presentation) ?? {};
    const result = await this.dependencies.messages.append({
      commandId: runtimeCommandId(input.commandPrefix, input.messageId),
      messageId: input.messageId,
      channelId: input.channelId,
      body: input.body,
      ...(input.messageKind ? { messageKind: input.messageKind } : {}),
      ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}),
      ...(input.underMessageId ? { underMessageId: input.underMessageId } : {}),
      principal: { kind: "agent", id: session.principal.agentId },
      agentRunProof: {
        runId: session.principal.runId,
        executionKey: session.principal.executionKey,
        instanceId: session.run.instanceId,
      },
      senderSnapshot,
      ...(input.residual ? { residual: input.residual } : {}),
      ...(input.waitsOnUserIds ? { waitsOnUserIds: input.waitsOnUserIds } : {}),
    }, { actorUserId: session.principal.ownerUserId, senderRunId: session.principal.runId });
    requiredNonnegativeInteger(result.sequence, "append-message.sequence");
    await this.recoverActiveStallNotice(session);
    return {
      type: "channel_message_dispatched",
      requestId,
      messageId: input.messageId,
      channelId: input.channelId,
      recipients: [],
    };
  }

  private agentStreamSender(session: Readonly<AgentInstanceRuntimeSession>): MessageSender {
    const pres = session.presentation;
    return {
      kind: "agent",
      identityId: session.principal.agentId,
      label: session.principal.agentName,
      agentName: session.principal.agentName,
      userId: session.principal.ownerUserId,
      email: "",
      instanceId: session.run.instanceId,
      ...(session.run.channelInstanceId ? { channelInstanceId: session.run.channelInstanceId } : {}),
      ...(pres?.gitBranch ? { gitBranch: pres.gitBranch } : {}),
      ...(pres?.model ? { model: pres.model } : {}),
      ...(pres?.effort ? { effort: pres.effort } : {}),
    };
  }

  private agentStreamAuthorLabel(session: Readonly<AgentInstanceRuntimeSession>): string {
    return session.run.channelInstanceId
      ? `${session.principal.agentName}:${session.run.channelInstanceId}`
      : session.principal.agentName;
  }

  private recordBlockStreamLiveRev(blockId: string, liveRev: number | undefined): void {
    if (typeof liveRev !== "number" || !Number.isSafeInteger(liveRev) || liveRev < 1) return;
    const prev = this.lastBlockStreamLiveRev.get(blockId) ?? 0;
    if (liveRev <= prev) return;
    if (!this.lastBlockStreamLiveRev.has(blockId) && this.lastBlockStreamLiveRev.size >= MAX_TRACKED_BLOCK_STREAM_REVS) {
      const oldest = this.lastBlockStreamLiveRev.keys().next().value;
      if (oldest !== undefined) this.lastBlockStreamLiveRev.delete(oldest);
    }
    this.lastBlockStreamLiveRev.set(blockId, liveRev);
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
    if (graceMs <= 0) {
      this.cancelPendingDisconnectStreamAbort(instanceId);
      await this.releaseActiveBlockStreams(instanceId, "disconnect");
      return;
    }
    this.cancelPendingDisconnectStreamAbort(instanceId);
    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    const entry = {
      timer: undefined as unknown as ReturnType<typeof setTimeout>,
      resolve: resolveDone,
    };
    entry.timer = setTimeout(() => {
      if (this.pendingDisconnectStreamAborts.get(instanceId) !== entry) {
        resolveDone();
        return;
      }
      this.pendingDisconnectStreamAborts.delete(instanceId);
      void this.releaseActiveBlockStreams(instanceId, "disconnect").finally(resolveDone);
    }, graceMs);
    if (typeof (entry.timer as { unref?: () => void }).unref === "function") {
      (entry.timer as { unref: () => void }).unref();
    }
    this.pendingDisconnectStreamAborts.set(instanceId, entry);
    this.dependencies.runInBackground?.(done);
  }

  private trackActiveBlockStream(instanceId: string, tracked: TrackedAgentBlockStream): void {
    let streams = this.activeBlockStreams.get(instanceId);
    if (!streams) {
      this.activeBlockStreams.set(instanceId, streams = new Map());
    }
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
    await Promise.all(
      [...streams.values()].map(async (tracked) => {
        // Drop the old replay before yielding so a concurrent reopen keeps its new snapshot.
        // The DO releases the writer in both cases. Only an explicit stop retracts content.
        if (reason === "disconnect") this.forgetBlockState?.(tracked.channelId, tracked.blockId);
        const res = await this.dependencies.blockStream!.abort({
          channelId: tracked.channelId,
          blockId: tracked.blockId,
          ownerId: instanceId,
        }).catch(() => undefined);
        if (res?.stateFrame) {
          this.recordBlockStreamLiveRev(tracked.blockId, res.stateFrame.liveRev);
          if (reason === "unregister") this.publishBlockState?.(res.stateFrame);
        }
      }),
    );
  }

  private blockStreamResultMessage(input: {
    readonly requestId?: string;
    readonly channelId: string;
    readonly blockId: string;
    readonly action: "open" | "close" | "abort";
    readonly ok: boolean;
    readonly entityVersion?: number;
    readonly sequence?: number;
    readonly body?: string;
    readonly notice?: string;
    readonly code?: string;
    readonly error?: string;
  }): AgentInstanceServerMessage {
    return {
      type: "block_stream_result",
      ...(input.requestId ? { requestId: input.requestId } : {}),
      channelId: input.channelId,
      blockId: input.blockId,
      action: input.action,
      ok: input.ok,
      ...(typeof input.entityVersion === "number" ? { entityVersion: input.entityVersion } : {}),
      ...(typeof input.sequence === "number" ? { sequence: input.sequence } : {}),
      ...(typeof input.body === "string" ? { body: input.body } : {}),
      ...(typeof input.notice === "string" ? { notice: input.notice } : {}),
      ...(input.code ? { code: input.code } : {}),
      ...(input.error ? { error: input.error } : {}),
    };
  }

  private blockStreamUnavailable(
    action: "open" | "close",
    requestId: string | undefined,
    channelId: string,
    blockId: string,
  ): AgentInstanceServerMessage {
    return this.blockStreamResultMessage({
      requestId,
      channelId,
      blockId,
      action,
      ok: false,
      code: "block_stream_unavailable",
      error: "Block stream DO port is unavailable",
    });
  }

  private invalidBlockStreamFrame(
    action: "open" | "close",
    message: { readonly requestId?: string; readonly channelId: string; readonly blockId?: unknown },
  ): AgentInstanceServerMessage {
    return this.blockStreamResultMessage({
      requestId: message.requestId,
      channelId: message.channelId,
      blockId: typeof message.blockId === "string" ? message.blockId : "",
      action,
      ok: false,
      code: `invalid_block_stream_${action}`,
      error: `Invalid block_stream_${action} frame`,
    });
  }

  private async handleBlockStreamOpen(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"block_stream_open">,
  ): Promise<AgentInstanceServerMessage | undefined> {
    const parsed = parseAgentBlockStreamOpen(message);
    if (!parsed) return this.invalidBlockStreamFrame("open", message);
    if (!this.dependencies.blockStream) {
      return this.blockStreamUnavailable("open", parsed.requestId, parsed.channelId, parsed.blockId);
    }
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const sender = this.agentStreamSender(session);
    const authorLabel = this.agentStreamAuthorLabel(session);
    const existing = this.activeBlockStreams.get(session.run.instanceId)?.get(parsed.blockId);
    const since = parsed.mode === "create" ? (existing?.since ?? Date.now()) : undefined;
    const minLiveRev = Math.max(
      existing?.lastLiveRev ?? 0,
      this.lastBlockStreamLiveRev.get(parsed.blockId) ?? 0,
    );
    const principal = {
      kind: "agent" as const,
      id: session.principal.agentId,
      agentSpaceId: session.principal.spaceId,
      label: authorLabel,
      actorSnapshot: sender as unknown as Record<string, unknown>,
    };
    const res = await this.dependencies.blockStream.open({
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      ownerId: session.run.instanceId,
      authorLabel,
      mode: parsed.mode,
      ...(parsed.initialText !== undefined ? { initialText: parsed.initialText } : {}),
      ...(parsed.baseBody !== undefined ? { baseBody: parsed.baseBody } : {}),
      ...(parsed.expectedEntityVersion !== undefined ? { expectedEntityVersion: parsed.expectedEntityVersion } : {}),
      ...(parsed.placement ? { placement: parsed.placement } : {}),
      ...(parsed.mode === "create" ? { from: sender, since } : {}),
      ...(minLiveRev > 0 ? { minLiveRev } : {}),
      principal,
    });
    if (res.ok) {
      const initialText = parsed.initialText ?? "";
      this.trackActiveBlockStream(session.run.instanceId, {
        channelId: parsed.channelId,
        blockId: parsed.blockId,
        mode: parsed.mode,
        authorLabel,
        ...(parsed.placement ? { placement: parsed.placement } : {}),
        ...(parsed.mode === "create" ? { from: sender, since } : {}),
        ...(parsed.baseBody !== undefined ? { baseBody: parsed.baseBody } : {}),
        ...(parsed.expectedEntityVersion !== undefined ? { expectedEntityVersion: parsed.expectedEntityVersion } : {}),
        principal,
        streamedText: initialText,
        lastSeq: 0,
        lastLiveRev: res.stateFrame?.liveRev ?? (minLiveRev + 1),
        mirrorComplete: utf8ByteLength(initialText) <= BLOCK_STREAM_BODY_MAX_BYTES,
      });
      if (res.stateFrame) this.publishBlockState?.(res.stateFrame);
    }
    if (!parsed.requestId && res.ok) return undefined;
    return this.blockStreamResultMessage({
      requestId: parsed.requestId,
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      action: "open",
      ok: res.ok,
      code: res.code,
      error: res.error,
    });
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
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      ownerId: session.run.instanceId,
      seq: parsed.seq,
      append: parsed.append,
    });
    if (res.ok && !res.duplicate && res.stateFrame) {
      if (tracked && parsed.seq > tracked.lastSeq) {
        tracked.lastSeq = parsed.seq;
        if (tracked.mirrorComplete) {
          const nextText = `${tracked.streamedText}${parsed.append}`;
          if (utf8ByteLength(nextText) <= BLOCK_STREAM_BODY_MAX_BYTES) {
            tracked.streamedText = nextText;
          } else {
            tracked.mirrorComplete = false;
          }
        }
        tracked.lastLiveRev = Math.max(tracked.lastLiveRev, res.stateFrame.liveRev);
      }
      this.recordBlockStreamLiveRev(parsed.blockId, res.stateFrame.liveRev);
      this.publishBlockState?.(res.stateFrame);
      return undefined;
    }
    // Self-heal when the block DO evicted or hibernated mid-stream: reopen it from
    // the cell's mirrored prefix + this delta with a strictly dominating `minLiveRev`
    // so viewers keep streaming seamlessly without freezing until HTTP fallback.
    if (
      !res.ok
      && res.code === "block_stream_not_open"
      && tracked
      && tracked.channelId === parsed.channelId
      && tracked.mirrorComplete
      && parsed.seq === tracked.lastSeq + 1
    ) {
      const nextText = `${tracked.streamedText}${parsed.append}`;
      if (utf8ByteLength(nextText) <= BLOCK_STREAM_BODY_MAX_BYTES) {
        const minLiveRev = Math.max(
          tracked.lastLiveRev,
          this.lastBlockStreamLiveRev.get(parsed.blockId) ?? 0,
        );
        const reopened = await this.dependencies.blockStream.open({
          channelId: tracked.channelId,
          blockId: tracked.blockId,
          ownerId: session.run.instanceId,
          authorLabel: tracked.authorLabel,
          mode: tracked.mode,
          initialText: nextText,
          initialSeq: parsed.seq,
          ...(tracked.baseBody !== undefined ? { baseBody: tracked.baseBody } : {}),
          ...(tracked.expectedEntityVersion !== undefined ? { expectedEntityVersion: tracked.expectedEntityVersion } : {}),
          ...(tracked.placement ? { placement: tracked.placement } : {}),
          ...(tracked.from ? { from: tracked.from } : {}),
          ...(tracked.since !== undefined ? { since: tracked.since } : {}),
          ...(minLiveRev > 0 ? { minLiveRev } : {}),
          principal: tracked.principal,
        });
        if (reopened.ok) {
          tracked.streamedText = nextText;
          tracked.lastSeq = parsed.seq;
          const nextRev = reopened.stateFrame?.liveRev ?? (minLiveRev + 1);
          tracked.lastLiveRev = Math.max(tracked.lastLiveRev, nextRev);
          this.recordBlockStreamLiveRev(parsed.blockId, nextRev);
          if (reopened.stateFrame) this.publishBlockState?.(reopened.stateFrame);
        }
      }
    }
    return undefined;
  }

  private async handleBlockStreamClose(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"block_stream_close">,
  ): Promise<AgentInstanceServerMessage> {
    const parsed = parseAgentBlockStreamClose(message);
    if (!parsed) return this.invalidBlockStreamFrame("close", message);
    if (!this.dependencies.blockStream) {
      return this.blockStreamUnavailable("close", parsed.requestId, parsed.channelId, parsed.blockId);
    }
    const rejectAndAbort = async (code: string, error: string): Promise<AgentInstanceServerMessage> => {
      this.untrackActiveBlockStream(session.run.instanceId, parsed.blockId);
      const aborted = await this.dependencies.blockStream!.abort({
        channelId: parsed.channelId,
        blockId: parsed.blockId,
        ownerId: session.run.instanceId,
      }).catch(() => undefined);
      if (aborted?.stateFrame) this.publishBlockState?.(aborted.stateFrame);
      return this.blockStreamResultMessage({
        requestId: parsed.requestId,
        channelId: parsed.channelId,
        blockId: parsed.blockId,
        action: "close",
        ok: false,
        code,
        error,
      });
    };
    if (typeof parsed.finalBody === "string" && containsRawSayMarker(parsed.finalBody)) {
      return rejectAndAbort(
        "raw_say_marker_in_message_body",
        "Refusing raw ⟦say⟧ reply markers in message body",
      );
    }
    if (parsed.launch !== true && typeof parsed.finalBody === "string" && summonMentions(parsed.finalBody).length > 0) {
      return rejectAndAbort(
        "agent_instance_required",
        "Mention an existing @agent:N instance or pass launch to start a new Agent",
      );
    }
    const sender = this.agentStreamSender(session);
    const presentation = agentMessagePresentation(session.presentation) ?? {};
    const senderSnapshot = { ...sender, ...presentation };
    const appMetadata = parsed.metadata ? callerMessageMetadata(parsed.metadata) : {};
    const residual: Record<string, unknown> = Object.keys(appMetadata).length > 0
      ? { appMetadata }
      : {};
    const principal = {
      kind: "agent" as const,
      id: session.principal.agentId,
      agentSpaceId: session.principal.spaceId,
      writeProof: {
        runId: session.principal.runId,
        instanceId: session.run.instanceId,
        executionKey: session.principal.executionKey,
      },
    };
    const createCommand: Record<string, unknown> = {
      commandId: runtimeCommandId("agent-stream-create", parsed.requestId),
      messageId: parsed.blockId,
      channelId: parsed.channelId,
      principal,
      agentRunProof: {
        runId: session.principal.runId,
        executionKey: session.principal.executionKey,
        instanceId: session.run.instanceId,
      },
      senderSnapshot,
      ...(parsed.finalReplyExecutionId ? { finalReplyExecutionId: parsed.finalReplyExecutionId } : {}),
      ...(parsed.readThroughSequence !== undefined ? { readThroughSequence: parsed.readThroughSequence } : {}),
      ...(parsed.wait !== undefined ? { awaitsResponse: parsed.wait } : {}),
      ...(parsed.launch !== undefined ? { launch: parsed.launch } : {}),
      ...(parsed.attachments !== undefined ? { attachments: parsed.attachments } : {}),
      ...(Object.keys(residual).length > 0 ? { residual } : {}),
    };
    const editCommand: Record<string, unknown> = {
      commandId: runtimeCommandId("agent-stream-edit", parsed.requestId),
      messageId: parsed.blockId,
      channelId: parsed.channelId,
      actorSnapshot: senderSnapshot,
      principal,
    };
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const trackedBeforeClose = this.activeBlockStreams.get(session.run.instanceId)?.get(parsed.blockId);
    const closePayload = {
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      ownerId: session.run.instanceId,
      ...(parsed.finalBody !== undefined ? { finalBody: parsed.finalBody } : {}),
      actorUserId: session.principal.ownerUserId,
      senderInstanceId: session.run.instanceId,
      senderRunId: session.principal.runId,
      fallbackSender: sender as unknown as Record<string, unknown>,
      createCommand,
      editCommand,
    };
    let res = await this.dependencies.blockStream.close(closePayload);
    if (
      !res.ok
      && res.code === "block_stream_not_open"
      && trackedBeforeClose
      && trackedBeforeClose.channelId === parsed.channelId
    ) {
      const recoveryBody = parsed.finalBody ?? (trackedBeforeClose.mirrorComplete ? trackedBeforeClose.streamedText : undefined);
      if (recoveryBody !== undefined && utf8ByteLength(recoveryBody) <= BLOCK_STREAM_BODY_MAX_BYTES) {
        const minLiveRev = Math.max(
          trackedBeforeClose.lastLiveRev,
          this.lastBlockStreamLiveRev.get(parsed.blockId) ?? 0,
        );
        const reopened = await this.dependencies.blockStream.open({
          channelId: trackedBeforeClose.channelId,
          blockId: trackedBeforeClose.blockId,
          ownerId: session.run.instanceId,
          authorLabel: trackedBeforeClose.authorLabel,
          mode: trackedBeforeClose.mode,
          initialText: recoveryBody,
          ...(trackedBeforeClose.baseBody !== undefined ? { baseBody: trackedBeforeClose.baseBody } : {}),
          ...(trackedBeforeClose.expectedEntityVersion !== undefined
            ? { expectedEntityVersion: trackedBeforeClose.expectedEntityVersion }
            : {}),
          ...(trackedBeforeClose.placement ? { placement: trackedBeforeClose.placement } : {}),
          ...(trackedBeforeClose.from ? { from: trackedBeforeClose.from } : {}),
          ...(trackedBeforeClose.since !== undefined ? { since: trackedBeforeClose.since } : {}),
          ...(minLiveRev > 0 ? { minLiveRev } : {}),
          principal: trackedBeforeClose.principal,
        });
        if (reopened.ok) {
          res = await this.dependencies.blockStream.close(closePayload);
        }
      }
    }
    // A rejected replay has not ended the original stream. It still owns the
    // writer slot and remains eligible for disconnect cleanup or a full retry.
    if (res.code !== "block_stream_prefix_mismatch") {
      this.untrackActiveBlockStream(session.run.instanceId, parsed.blockId);
    }
    if (res.ok) {
      await this.recoverActiveStallNotice(session);
      this.lastBlockStreamLiveRev.delete(parsed.blockId);
    } else if (res.stateFrame) {
      this.recordBlockStreamLiveRev(parsed.blockId, res.stateFrame.liveRev);
    }
    if (res.stateFrame) this.publishBlockState?.(res.stateFrame);
    return this.blockStreamResultMessage({
      requestId: parsed.requestId,
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      action: "close",
      ok: res.ok,
      entityVersion: res.entityVersion,
      sequence: res.sequence,
      body: res.body,
      notice: res.notice,
      code: res.code,
      error: res.error,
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
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      ownerId: session.run.instanceId,
    });
    if (res.stateFrame) {
      this.recordBlockStreamLiveRev(parsed.blockId, res.stateFrame.liveRev);
      this.publishBlockState?.(res.stateFrame);
    }
    if (!parsed.requestId) return undefined;
    return this.blockStreamResultMessage({
      requestId: parsed.requestId,
      channelId: parsed.channelId,
      blockId: parsed.blockId,
      action: "abort",
      ok: res.ok,
      code: res.code,
      error: res.error,
    });
  }

  private async acknowledgeInboxWake(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"agent_inbox_ack">,
  ): Promise<undefined> {
    if (!this.dependencies.agentInbox) throw new Error("Agent inbox authority is unavailable");
    const inboxId = typeof message.inboxId === "string" ? message.inboxId.trim() : "";
    if (message.channelId !== session.run.channelId || !inboxId || inboxId.length > 300) throw new RuntimeClientOperationError("invalid_agent_message_fields");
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
      return this.acknowledgeInboxWake(session, {
        type: "agent_inbox_ack", channelId: message.channelId, inboxId: message.messageId,
      });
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

  private async emitJoinBirthMetric(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"join_channel">,
    result: AuthorityOutput,
  ): Promise<void> {
    // Room join_birth: empty afterSequence / zero history still stamps the
    // channel cursor and fans out channel_history_replayed to Human sockets.
    if (message.afterSequence !== undefined) return;
    await this.emitHistoryMetric(session, message.channelId, {
      mode: "join_birth",
      limit: message.historyLimit ?? 0,
      entryCount: 0,
      afterSequence: undefined,
      cursorSequence: 0,
      tailSequence: 0,
      truncated: false,
    });
    // Room reconnect catch-up on join also emits afterSequence metrics when
    // history frames were delivered after the stored cursor.
    const observability = historyObservability(result);
    if (observability && observability.entryCount > 0) {
      await this.emitHistoryMetric(session, message.channelId, afterSequenceMetricFields(observability));
    }
  }

  private async emitReplayMetric(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: Message<"replay_channel_history">,
    result: AuthorityOutput,
  ): Promise<void> {
    const observability = historyObservability(result);
    if (observability) {
      await this.emitHistoryMetric(session, message.channelId, afterSequenceMetricFields(observability));
      return;
    }
    const frames = Array.isArray(result) ? result : result ? [result] : [];
    const replayed = frames.filter((frame) =>
      frame && typeof frame === "object" && (frame as { type?: string }).type === "channel_history_replay"
    ) as Array<{ message?: { sequence?: number } }>;
    const sequences = replayed
      .map((frame) => frame.message?.sequence)
      .filter((value): value is number => Number.isSafeInteger(value));
    const replayedSequence = sequences.length ? Math.max(...sequences) : 0;
    await this.emitHistoryMetric(session, message.channelId, {
      mode: "afterSequence",
      limit: message.historyLimit ?? 0,
      entryCount: replayed.length,
      afterSequence: message.afterSequence ?? 0,
      cursorSequence: message.afterSequence ?? 0,
      replayedSequence,
      tailSequence: replayedSequence,
      truncated: false,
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
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ userId: session.principal.ownerUserId, event }),
        },
      ))));
    } catch {
      // Best-effort observability.
    }
  }

  private async unregister(
    session: Readonly<AgentInstanceRuntimeSession>,
    requestId?: string,
  ): Promise<AgentInstanceServerMessage> {
    const response = await queryAgentInstanceRun(this.dependencies.runtime, {
      runId: session.run.runId,
      ownerUserId: session.principal.ownerUserId,
    });
    const run = recordValue(response.run, "run");
    const metadata = recordValue(run.metadata, "run.metadata");
    // An unregister belongs to this authenticated connection, not whichever
    // successor happens to own the Instance when the Run read completes.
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
      // For daemon-managed executions, the authenticated host exit report
      // owns completed/failed Run terminality. Stopping the Run here races
      // that report and can mask an exit-0 result as `stopped`. Unmanaged
      // Agent unregisters retain their existing terminal semantics.
      terminal: agentInstanceUnregisterIsTerminal(metadata),
    });
    // The transport forgets this socket without a close callback, so release
    // the live binding here: a kept one fails every peer's next live signal.
    this.persistedPresentationDigests.delete(session.run.instanceId);
    this.activeStallNotices.delete(session.run.instanceId);
    await this.releaseActiveBlockStreams(session.run.instanceId, "unregister");
    await this.settleRunningEvaluationTraces(session);
    await this.dependencies.signals.disconnected?.(session);
    return { type: "unregistered", requestId };
  }
}

const EXPECTED_TRANSPORT_OFFLINE_FENCE_CODES = new Set([
  "conflict",
  "not_found",
  "space_not_found",
]);

function isExpectedTransportOfflineFenceError(error: unknown): boolean {
  return (
    error instanceof ControlError &&
    error.retryable !== true &&
    EXPECTED_TRANSPORT_OFFLINE_FENCE_CODES.has(error.code)
  );
}

function shouldRetryTransportOfflineError(error: unknown): boolean {
  if (error instanceof DatabaseCircuitOpenError) return false;
  if (error instanceof ControlError) return error.retryable === true;
  return true;
}

function runPrincipal(value: AgentRunPrincipal): AgentInstanceRunPrincipal {
  return {
    ownerUserId: value.ownerUserId,
    agentId: value.agentId,
    agentName: value.agentName,
    spaceId: value.spaceId,
    runId: value.runId,
    executionKey: value.executionKey,
    channelId: value.channelId,
    machineId: value.machineId,
    hostId: value.hostId,
  };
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
      id: run.instanceId,
      channelInstanceId,
      channelId: principal.channelId,
      label: `${principal.agentName || "agent"}:${channelInstanceId}`,
      connectedAt: now,
      lastSeenAt: now,
      status: run.instanceStatus,
      ...(run.machineId ? { machineId: run.machineId } : {}),
      ...(run.hostId ? { hostId: run.hostId } : {}),
      ...(run.cwd ? { cwd: run.cwd } : {}),
      ...presentation,
    }],
  };
}

function assertBoundChannel(session: Readonly<AgentInstanceRuntimeSession>, message: PortMessage): void {
  if ("channelId" in message && typeof message.channelId === "string" &&
      message.channelId !== session.principal.channelId) {
    throw new RuntimeClientOperationError("agent_channel_scope_mismatch");
  }
}

const ACTIVITY_MESSAGE_ID = /^[A-Za-z0-9._-]{1,160}$/u;

/** Validates an optional caller-chosen activity message id (no colons, so reserved system prefixes cannot be forged). */
function validatedActivityMessageId(value: unknown, clientVersion?: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !ACTIVITY_MESSAGE_ID.test(value)) {
    throw new RuntimeClientOperationError("invalid_channel_activity", {
      reason: "activity_message_id", clientVersion,
    });
  }
  return value;
}

/** Validates an optional placement anchor message id on `channel_activity`. */
function validatedActivityAnchorId(value: unknown, reason: string, clientVersion?: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || trimmed.length > 160 || /\s/u.test(trimmed)) {
    throw new RuntimeClientOperationError("invalid_channel_activity", {
      reason, clientVersion,
    });
  }
  return trimmed;
}

function assertAgentAppendEnvelope(message: Message<"channel_message">): void {
  const allowed = new Set([
    "appMentions",
    "body",
    "channelId",
    "metadata",
    "replyToMessageId",
    "requestId",
    "type",
  ]);
  const unexpected = Object.keys(message).filter((field) => !allowed.has(field));
  if (unexpected.length > 0) {
    throw new RuntimeClientOperationError("invalid_agent_message_fields");
  }
}

type HistoryObservability = {
  mode: string;
  limit: number;
  entryCount: number;
  afterSequence: number;
  cursorSequence: number;
  effectiveAfterSequence: number;
  replayedSequence: number;
  tailSequence: number;
  truncated: boolean;
};

function historyObservability(result: AuthorityOutput): HistoryObservability | undefined {
  if (!result || typeof result !== "object") return undefined;
  const observability = (result as { observability?: Record<string, unknown> }).observability;
  if (!observability || typeof observability !== "object") return undefined;
  const entryCount = Number(observability.entryCount);
  const afterSequence = Number(observability.afterSequence);
  const cursorSequence = Number(observability.cursorSequence);
  const effectiveAfterSequence = Number(observability.effectiveAfterSequence);
  const replayedSequence = Number(observability.replayedSequence);
  const tailSequence = Number(observability.tailSequence);
  const limit = Number(observability.limit);
  if (![entryCount, afterSequence, cursorSequence, effectiveAfterSequence, replayedSequence, tailSequence, limit]
    .every((value) => Number.isSafeInteger(value))) {
    return undefined;
  }
  return {
    mode: typeof observability.mode === "string" ? observability.mode : "afterSequence",
    limit,
    entryCount,
    afterSequence,
    cursorSequence,
    effectiveAfterSequence,
    replayedSequence,
    tailSequence,
    truncated: observability.truncated === true,
  };
}

function afterSequenceMetricFields(observability: HistoryObservability): Record<string, unknown> {
  return {
    mode: "afterSequence",
    limit: observability.limit,
    entryCount: observability.entryCount,
    afterSequence: observability.afterSequence,
    cursorSequence: observability.cursorSequence,
    effectiveAfterSequence: observability.effectiveAfterSequence,
    replayedSequence: observability.replayedSequence,
    tailSequence: observability.tailSequence,
    truncated: observability.truncated,
  };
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
  if (!isLiveAgentStatus(value)) {
    throw new RuntimeClientOperationError("agent_instance_not_live");
  }
  return value;
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} is required`);
  return value.trim();
}

function requiredNonnegativeInteger(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || Number(value) < 0) throw new Error(`${field} is invalid`);
  return Number(value);
}

/** Hub reads a usage limit from the original error, whatever the host said. */
function classifiedTurnFailure(message: Message<"agent_lifecycle">): Message<"agent_lifecycle"> {
  if (shouldPersistAgentTurnFailureNotice(message)) {
    message = { ...message, detail: safeAgentFailureDetail(message.detail) };
  }
  if (message.layer !== AGENT_TURN_FAILURE_LIFECYCLE_LAYER || message.status !== AGENT_TURN_FAILURE_LIFECYCLE_STATUS ||
      message.reason !== AGENT_TURN_FAILURE_LIFECYCLE_REASON) return message;
  const limit = agentUsageLimitFromError(message.detail);
  return limit ? { ...message, reason: AGENT_USAGE_LIMIT_LIFECYCLE_REASON,
    ...(limit.resetsAt && !message.resetsAt ? { resetsAt: limit.resetsAt } : {}) } : message;
}

function turnFailureLifecycle(channelId: string, error: string): Message<"agent_lifecycle"> {
  return classifiedTurnFailure({ type: "agent_lifecycle", channelId,
    layer: AGENT_TURN_FAILURE_LIFECYCLE_LAYER, status: AGENT_TURN_FAILURE_LIFECYCLE_STATUS,
    reason: AGENT_TURN_FAILURE_LIFECYCLE_REASON, detail: safeAgentFailureDetail(error),
    snapshot: { run: "failed", process: "online" } });
}

/** Hub's words for what a parameter control did, from the Instance's facts. */
export function parameterControlNotice(label: string,
  result: Pick<Message<"agent_parameter_control_result">, "parameter" | "action" | "current" | "pending" | "choices" | "notice" | "error">): string {
  const who = label.replace(/[@＠`\r\n]/gu, " ").trim() || "The agent";
  const text = (value: unknown) => typeof value === "string" ? boundAgentTurnFailureDetail(value).replace(/[@＠]/gu, "﹫") : "";
  const parameter = text(result.parameter);
  const named = parameter ? `\`${parameter}\`` : "a parameter";
  if (text(result.error)) {
    return `Could not ${result.action === "query" ? "read" : "change"} ${named} for ${who}: ${text(result.error)}`;
  }
  const current = text(result.current) || "not reported";
  const pending = text(result.pending);
  const choices = Array.isArray(result.choices) ? result.choices.slice(0, 25).map(text).filter(Boolean) : [];
  const providerNote = text(result.notice) ? ` (${text(result.notice)})` : "";
  if (result.action === "query") {
    return `${who} ${named}: \`${current}\`${providerNote}.${pending ? ` Pending selection: \`${pending}\`.` : ""}${choices.length ? ` Choices: ${choices.join(", ")}.` : ""}`;
  }
  if (pending) {
    return `Selected ${named} to \`${pending}\` for ${who}; awaiting provider confirmation (current: \`${current}\`)${providerNote}.`;
  }
  if (!text(result.current)) return `The provider has not reported ${named} for ${who}${providerNote}.`;
  return `Set ${named} to \`${current}\` for ${who}${providerNote}.`;
}
