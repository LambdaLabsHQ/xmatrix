import * as mbt from "#mbt/agent_ports";
import {
  abortLiveChannelBlockStream,
  closeLiveChannelBlockStream,
  deltaLiveChannelBlockStream,
  openLiveChannelBlockStream,
} from "../channel-block-session-sync";
import { containsRawSayMarker } from "../raw-say-marker";
import { createChannelCollaboratorReconcilePort, reconcileChannelCollaboratorAction, type ReconcileChannelCollaboratorsResult } from "../channel-collaborators-reconcile";
import { EXPECTED_USAGE_LIMIT_HANDOFF_REFUSAL_CODES } from "../handoff-successor";
import { recordRepeatedAgentProblem, updateAgentProblem } from "../agent-problem-notice";
import { patchCommandResultControls, recordCommandResult, settleQuestionnaireInPlace } from "../command-result";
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
  BLOCK_STREAM_BODY_MAX_BYTES,
  BLOCK_STREAM_V1_CAPABILITY,
  normalizeAgentInstanceDurablePresentation,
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
  HARNESS_QUESTIONNAIRE_KIND,
  normalizeNornCardPresentation,
  HUB_CAPABILITY_CHANNEL_DOCUMENT_V1,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1,
  type AgentRuntimeState,
  type HumanChannelBlockStateMessage,
  type NornRequestCardMetadata,
  type SerializedAgent,
} from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import { appendNoticeWithReplyFallback, stalledTurnNotice, type ActiveStalledTurnNotice } from "./agent-stalled-turn-notice";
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
import { runtimeMessages, recordValue, runtimeCommandId, runtimeVersionedCommandId, type RuntimeMessages } from "./runtime-messages";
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
import { usageLimitHandoffTarget, usageLimitHandoffIds } from "./agent-usage-limit-handoff";
import { recordInstancePresentation, runtimeRepository } from "../runtime-repository";
import { deliverQuotaWakes } from "../quota-waits";
import { offerUsageLimitRecovery, type UsageLimitRecovery } from "../agent-quota-retry";
import { openNornRequests, registerHarnessQuestionInNorn, withdrawHarnessQuestionInNorn } from "../norn-programs";
import { ControlError, DatabaseCircuitOpenError, readRunLaunchContextWatermark, type RegistrationUsageLimit, type RunLaunchContextWatermark } from "@xmatrix/db";
import { createPostgresAuthorityDatabase } from "../postgres-authority-fleet";
import { resolveHubHandshakeIdentity, type HubHandshakeIdentity } from "./hub-handshake-metadata";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<AgentInstanceClientMessage, { type: Type }>;
type PortMessage = Exclude<AgentInstanceClientMessage, AgentInstanceConnectMessage | Message<"ping"> | Message<"refresh_auth">>;
type HistoryMessage = Message<"join_channel"> | Message<"leave_channel"> | Message<"replay_channel_history"> | Message<"get_channel_history">;
type RuntimeSignalMessage = Exclude<
  PortMessage,
  HistoryMessage | Message<"unregister"> | Message<"channel_message"> | Message<"channel_activity"> |
  Message<"channel_message_ack"> | Message<"agent_inbox_ack"> | Message<"agent_turn_retry"> | Message<"harness_question_closed"> |
  Message<"agent_parameter_control_result"> | Message<"agent_control_switch_applied"> |
  Message<"block_stream_open"> | Message<"block_stream_delta"> | Message<"block_stream_close"> | Message<"block_stream_abort">
>;
type AuthorityOutput = AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined;

export const AGENT_INSTANCE_HUB_CAPABILITIES = [
  "channel_activity", "channel_activity_work", "channel_activity_work_diff", "channel_activity_work_progress",
  "block_evaluation_trace_v1", "agent_turn_retry", "agent_turn_retry_channel_message",
  "harness_question_closed", "agent_parameter_control_result", "agent_parameter_control_pending_v1", "switch_continuation",
  AGENT_INBOX_ACK_CAPABILITY, AGENT_RUNTIME_TURN_INTERRUPT, AGENT_RUNTIME_QUEUED_CONTROL_SWITCH,
  AGENT_CONNECT_JOIN_CHANNEL_CAPABILITY, AGENT_JOIN_EDIT_CATCHUP_CAPABILITY,
  PAGE_ASSISTANT_OUTPUT_CAPABILITY, PAGE_COWRITE_OUTPUT_CAPABILITY, PAGE_COWRITE_INPUT_CAPABILITY,
  HUB_CAPABILITY_WORKING_PRESENCE_CHAR_SPAN_V1, HUB_CAPABILITY_CHANNEL_DOCUMENT_V1, BLOCK_STREAM_V1_CAPABILITY,
] as const;

export const AGENT_DISCONNECT_STREAM_ABORT_GRACE_MS = 15_000;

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
  connected?(session: Readonly<AgentInstanceRuntimeSession>, deliver: (message: AgentInstanceServerMessage) => Promise<void>): void | Promise<void>;
  disconnected?(session: Readonly<AgentInstanceRuntimeSession>): void | Promise<void>;
}

export type UsageLimitHandoffOutcome =
  | { readonly kind: "handed_off"; readonly entry: ReconcileChannelCollaboratorsResult["body"]["applied"][number] }
  | { readonly kind: "noop" }
  | { readonly kind: "failed"; readonly code?: string; readonly expectedRefusal: boolean };

/** Classify a declarative usage-limit handoff reconcile response so expected operational refusals and no-ops never emit false Sentry errors. */
export function classifyUsageLimitHandoffOutcome(
  result: Pick<ReconcileChannelCollaboratorsResult, "status" | "body">,
): UsageLimitHandoffOutcome {
  const handoffEntry = result.body.applied.find((item) => item.kind === "handoff");
  if (result.status === 200 && result.body.ok) {
    if (handoffEntry && handoffEntry.status !== "error") {
      return { kind: "handed_off", entry: handoffEntry };
    }
    return { kind: "noop" };
  }
  const errors = result.body.applied.filter((item) => item.status === "error");
  const code = errors.find((item) => typeof item.code === "string" && item.code.trim())?.code
    ?? (typeof result.body.code === "string" && result.body.code.trim() ? result.body.code.trim() : undefined);
  const expectedRefusal = result.status === 200 && errors.length > 0 && errors.every(
    (item) => item.code !== undefined && EXPECTED_USAGE_LIMIT_HANDOFF_REFUSAL_CODES.has(item.code),
  );
  return { kind: "failed", ...(code ? { code } : {}), expectedRefusal };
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
  pullRequestOpened?(input: { spaceId: string; channelId: string; ownerUserId: string; repository: string; number: number; commandId: string; subscriberInstanceId?: string; underMessageId?: string; afterMessageId?: string }): Promise<unknown>;
  turnRetry?(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_turn_retry">): Promise<AuthorityOutput>;
  signedOutTurn?(session: Readonly<AgentInstanceRuntimeSession>): Promise<SignedOutRefusal | undefined>;
  recordSignedOutTurn?(session: Readonly<AgentInstanceRuntimeSession>): Promise<unknown>;
  settleQuestionnaire?(input: Parameters<typeof settleQuestionnaireInPlace>[1]): ReturnType<typeof settleQuestionnaireInPlace>;
  agentInbox?: {
    listPending(input: { limit: number; afterInboxId?: string; spaceId: string; channelId: string; instanceId: string; requestId: string }): Promise<readonly { channelId: string; inboxId: string; wakeKind: string; body: string; createdAt: string; sourceBlockId: string | null; payload: Record<string, unknown> }[]>;
    acknowledge(input: { spaceId: string; channelId: string; inboxId: string; instanceId: string; requestId: string }): Promise<boolean>;
  };
  recordCommandResult?(input: Parameters<typeof recordCommandResult>[1]): Promise<void>;
  registerHarnessQuestion?(input: Parameters<typeof registerHarnessQuestionInNorn>[1]): Promise<NornRequestCardMetadata | undefined>;
  withdrawHarnessQuestion?(input: Parameters<typeof withdrawHarnessQuestionInNorn>[1]): Promise<void>;
  observeAgentLaunchStage?(stage: string, outcome: "ok" | "error", durationMs: number): void;
  invocationsChanged?(channelId: string): Promise<void>;
  instanceRecords?: InstanceRecordCache;
  recordRepeat?(notice: Parameters<typeof recordRepeatedAgentProblem>[1]): Promise<boolean>;
  offerUsageLimitRetry?(input: UsageLimitRecovery): Promise<void>;
  handoffUsageLimitedInstance?(input: { channelId: string; actorUserId: string; requestId: string; target: string; ordinal: number; instanceId: string; sourceMessageId: string }): Promise<void>;
  holdsNornRequest?(session: Readonly<AgentInstanceRuntimeSession>): Promise<boolean>;
  settleQueuedControlSwitch?(input: { session: Readonly<AgentInstanceRuntimeSession>; message: Message<"agent_control_switch_applied"> }): Promise<void>;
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
    env: Env; history: AgentChannelHistoryPort; signals: AgentInstanceRuntimeSignalsPort;
    scheduleBackground?: (task: Promise<unknown>) => void;
    runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> };
    runtime?: AgentInstanceRuntime; messages?: RuntimeMessages;
    agentInbox?: PostgresAgentInstancePortDependencies["agentInbox"]; instanceRecords?: InstanceRecordCache;
  }): PostgresAgentInstancePort {
    return new PostgresAgentInstancePort({
      authenticate: (token) => verifyAuthToken(token, input.env),
      readLaunchWatermark: ({ spaceId, runId }) => readRunLaunchContextWatermark(
        createPostgresAuthorityDatabase(input.env, { applicationName: "xmatrix-launch-context-watermark-read", statementTimeoutMs: 3_000, transactionTimeoutMs: 5_000, lockTimeoutMs: 1_000 }),
        { requestId: `launch-watermark-read:${runId}`.slice(0, 200), spaceId, runId },
      ).catch(() => undefined),
      messages: input.messages ?? runtimeMessages(input.env, input.scheduleBackground, input.runtimeSelf),
      runtime: input.runtime ?? {
        getRun: ({ runId, ownerUserId }) => runtimeRepository(input.env).getRun({ requestId: crypto.randomUUID(), runId, actorUserId: ownerUserId }),
        transition: (command) => command.kind === "instance_presentation"
          ? recordInstancePresentation(input.env, {
            commandId: String(command.commandId), actorUserId: String(command.actorUserId),
            spaceId: String(command.spaceId), instanceId: String(command.instanceId),
            presentation: (command.presentation ?? null) as Record<string, unknown> | null,
            ...(typeof command.status === "string" ? { status: command.status } : {}),
            ...(command.ordering ? { ordering: command.ordering as { expectedVersion: number; runId: string; presenceSequence: number } } : {}),
            ...(typeof command.observeQuota === "boolean" ? { observeQuota: command.observeQuota } : {}),
            at: String(command.at) }).then(({ quotaWaitsReadyFor, ...recorded }) => {
            if (quotaWaitsReadyFor) {
              input.scheduleBackground?.(deliverQuotaWakes(input.env, quotaWaitsReadyFor).catch((error: unknown) =>
                console.warn("Quota wait delivery after an Instance reading failed", { error: error instanceof Error ? error.message : String(error) })));
            }
            return recorded;
          })
          : runtimeRepository(input.env).mutate(command),
        holdUsageLimit: (hold) => holdRegistrationUsageLimit(input.env, hold),
        markResting: async ({ runId, channelId, ownerUserId, resting }) => {
          const marked = await runtimeRepository(input.env).markRunResting({ requestId: crypto.randomUUID(), actorUserId: ownerUserId, runId, channelId, resting, windowMs: INSTANCE_IDLE_SLEEP_MS });
          if (marked.idleSleepAt) await wakeAgentLaunchCoordinator(input.env, channelId, ["idleSleep"]);
          return marked;
        },
      },
      turnRetry: (s, m) => reportAgentTurnRetry(input.env, s, m),
      recordRepeat: (n) => recordRepeatedAgentProblem(input.env, n),
      offerUsageLimitRetry: (r) => offerUsageLimitRecovery(input.env, r),
      handoffUsageLimitedInstance: async (h) => {
        const problemSource = { channelId: h.channelId, messageId: h.sourceMessageId };
        const sourceLabel = `@${h.target}`;
        await updateAgentProblem(input.env, problemSource, {
          handoff: { status: "handing_off", mode: "auto", source: sourceLabel, at: new Date().toISOString() },
        }).catch(() => undefined);
        const result = await reconcileChannelCollaboratorAction({
          action: { kind: "handoff", target: h.target, ordinal: h.ordinal, instanceId: h.instanceId, to: { agent: "auto", ordinal: h.ordinal } },
          port: createChannelCollaboratorReconcilePort({
            env: input.env, channelId: h.channelId, actorUserId: h.actorUserId, requestId: h.requestId,
            usageLimitFailureMessageId: h.sourceMessageId,
          }),
        });
        const outcome = classifyUsageLimitHandoffOutcome(result);
        if (outcome.kind === "handed_off") {
          const handoffEntry = outcome.entry;
          await updateAgentProblem(input.env, problemSource, {
            handoff: {
              status: "handed_off",
              mode: "auto",
              source: sourceLabel,
              ...(handoffEntry.detail ? { successorName: handoffEntry.detail } : {}),
              ...(handoffEntry.successorHarness ? { successorHarness: handoffEntry.successorHarness } : {}),
              ...(handoffEntry.successorInstanceId ? { successorInstanceId: handoffEntry.successorInstanceId } : {}),
              ...(handoffEntry.successorMachine ? { successorMachine: handoffEntry.successorMachine } : {}),
              at: new Date().toISOString(),
            },
          }).catch(() => undefined);
          return;
        }
        if (outcome.kind === "noop") {
          console.warn("Agent usage-limit handoff reconcile returned ok without a handoff entry", {
            channelId: h.channelId, instanceId: h.instanceId, target: h.target,
            sourceMessageId: h.sourceMessageId, status: result.status, applied: result.body.applied,
          });
          return;
        }
        await updateAgentProblem(input.env, problemSource, {
          handoff: {
            status: "failed",
            mode: "auto",
            source: sourceLabel,
            ...(outcome.code ? { reasonCode: outcome.code } : {}),
            at: new Date().toISOString(),
          },
        }).catch(() => undefined);
        const log = outcome.expectedRefusal ? console.warn : console.error;
        log(`Agent usage-limit handoff did not launch a successor${outcome.code ? ` (${outcome.code})` : ""}`, {
          channelId: h.channelId, instanceId: h.instanceId, target: h.target,
          sourceMessageId: h.sourceMessageId, status: result.status, code: outcome.code, error: result.body.error, applied: result.body.applied,
        });
      },
      holdsNornRequest: async (s) => (await openNornRequests(input.env, { channelId: s.run.channelId, runId: s.principal.runId, instanceId: s.run.instanceId })).some((r) => r.held),
      signedOutTurn: (s) => signedOutTurn(input.env, { runId: s.principal.runId, channelId: s.run.channelId, ownerUserId: s.principal.ownerUserId }),
      recordSignedOutTurn: (s) => runtimeRepository(input.env).recordRunSignedOutTurn({ requestId: crypto.randomUUID(), runId: s.principal.runId, actorUserId: s.principal.ownerUserId, at: new Date().toISOString() }),
      settleQuestionnaire: (s) => settleQuestionnaireInPlace(input.env, s),
      agentInbox: input.agentInbox ?? {
        listPending: (r) => listPendingAgentInboxWakes(input.env, r),
        acknowledge: (r) => acknowledgeAgentInboxWake(input.env, r),
      },
      recordCommandResult: (r) => recordCommandResult(input.env, r),
      registerHarnessQuestion: (r) => registerHarnessQuestionInNorn(input.env, r),
      withdrawHarnessQuestion: (w) => withdrawHarnessQuestionInNorn(input.env, w),
      settleQueuedControlSwitch: async ({ session, message }) => {
        const consumed = await consumeActiveInstancePendingSwitch(input.env, {
          commandId: `product:settle-pending-${message.kind}:${message.switchRequestId}`.slice(0, 200),
          channelId: session.run.channelId, instanceId: session.run.instanceId,
          switchRequestId: message.switchRequestId, kind: message.kind, selected: message.selected,
        });
        if (!consumed) return;
        await patchCommandResultControls(input.env, {
          channelId: session.run.channelId, messageId: consumed.sourceMessageId,
          settlement: { target: consumed.target, kind: consumed.kind, selected: consumed.selected, current: message.current ?? consumed.previousValue, ...(message.error ? { error: message.error } : {}) },
        });
      },
      history: input.history, signals: input.signals, atomicInstanceConnect: true,
      ...(input.scheduleBackground ? { runInBackground: input.scheduleBackground } : {}),
      pullRequestOpened: (o) => subscribeConversationToPullRequest(input.env, o),
      observeAgentLaunchStage: (stage, outcome, durationMs) => recordAgentLaunchStage({ env: input.env, stage, outcome, durationMs }),
      invocationsChanged: (channelId) => publishChannelInvocationsChanged(input.env, channelId),
      ...(input.instanceRecords ? { instanceRecords: input.instanceRecords } : {}),
      blockStream: {
        open: (r) => openLiveChannelBlockStream(input.env, r), delta: (r) => deltaLiveChannelBlockStream(input.env, r),
        close: (r) => closeLiveChannelBlockStream(input.env, r), abort: (r) => abortLiveChannelBlockStream(input.env, r),
      },
      hubIdentity: resolveHubHandshakeIdentity(input.env),
      ...(input.env.RELAY_RUNTIME ? { runtimeCells: (ownerUserId: string) => relayRuntimeCellsForOwners(input.env, [ownerUserId]) } : {}),
    });
  }

  private readonly state = mbt.postgresPortStateCreate();
  private readonly streamRegistry = mbt.blockStreamRegistryCreate();
  private readonly pendingDisconnectStreamAborts = new Map<string, { timer: ReturnType<typeof setTimeout>; resolve: () => void }>();
  private machineReachable?: (session: Readonly<AgentInstanceRuntimeSession>) => boolean;
  private publishBlockState?: (frame: HumanChannelBlockStateMessage) => void;
  private forgetBlockState?: (channelId: string, blockId: string) => void;
  readonly readDocumentWindows?: AgentInstanceSocketBackend["readDocumentWindows"];

  constructor(private readonly dependencies: PostgresAgentInstancePortDependencies) {
    this.readDocumentWindows = dependencies.history.readDocumentWindows;
    requireMethods(dependencies.history, ["join", "leave", "replay", "history"], "AgentChannelHistoryPort");
    requireMethods(dependencies.signals, ["publish"], "AgentInstanceRuntimeSignalsPort");
  }

  awaitControlResult(binding: AgentInstanceControlSwitchBinding, timeoutMs: number): Promise<AgentInstanceControlSwitchResult> {
    const await_ = this.dependencies.signals.awaitControlResult;
    if (!await_) return Promise.reject(new Error("This Runtime signal composition cannot await control results"));
    return await_.call(this.dependencies.signals, binding, timeoutMs);
  }

  async authenticate(message: AgentInstanceConnectMessage, admit?: (ownerUserId: string) => void): Promise<AgentInstanceAuthorityAuthentication> {
    const binding = await this.authenticationBinding(message.token, message, undefined, admit);
    const hubIdentity = this.dependencies.hubIdentity ?? resolveHubHandshakeIdentity();
    return {
      principal: binding.principal, run: binding.run,
      ...(binding.presentation ? { presentation: binding.presentation } : {}),
      connected: {
        type: "agent_instance_connected",
        agent: connectedAgent(binding.user, binding.principal, binding.run, message, binding.presentation),
        peers: [], ...(hubIdentity.hubVersion ? { hubVersion: hubIdentity.hubVersion } : {}),
        hubReleaseChannel: hubIdentity.hubReleaseChannel, hubCapabilities: [...AGENT_INSTANCE_HUB_CAPABILITIES],
      },
    };
  }

  async refresh(token: string, session: Readonly<AgentInstanceRuntimeSession>): Promise<AgentInstanceRunPrincipal> {
    return (await this.authenticationBinding(token, undefined, session)).principal;
  }

  async execute(session: Readonly<AgentInstanceRuntimeSession>, message: PortMessage): Promise<AuthorityOutput> {
    const hasChannelId = "channelId" in message && typeof message.channelId === "string";
    if (!mbt.validateBoundChannel(hasChannelId, hasChannelId ? (message as { channelId: string }).channelId : "", session.principal.channelId)) {
      throw new RuntimeClientOperationError("agent_channel_scope_mismatch");
    }
    switch (message.type) {
      case "join_channel": { const r = await this.dependencies.history.join(session, message); await this.emitJoinBirthMetric(session, message, r); return r; }
      case "leave_channel": return this.dependencies.history.leave(session, message);
      case "replay_channel_history": { const r = await this.dependencies.history.replay(session, message); await this.emitReplayMetric(session, message, r); return r; }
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
      case "event_publish": return message.eventType === "llm_trace" ? undefined : this.dependencies.signals.publish(session, message);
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
        await this.persistTurnFailureNotice(session, failure, await sha256Hex(failure.requestId ?? `${failure.reason ?? ""}\0${failure.detail ?? ""}`));
        return published;
      }
      case "presence_update": {
        const output = await this.dependencies.signals.publish(session, message);
        const presentation = mergeAgentInstancePresentation(session.presentation, message);
        const status = isLiveAgentStatus(message.status) ? message.status : session.run.instanceStatus;
        const hasUsage = Object.prototype.hasOwnProperty.call(message, "usage") && message.usage != null && typeof message.usage === "object";
        await this.persistInstancePresentation(
          session, presentation, Object.prototype.hasOwnProperty.call(message, "models"),
          Object.prototype.hasOwnProperty.call(message, "parameters"), status,
          mbt.shouldObserveQuotaFromUsageJson(hasUsage, hasUsage ? shieldJson(message.usage).json : ""),
        );
        const prevRt = session.presentation?.runtimeState;
        const nextRt = presentation?.runtimeState;
        const wasResting = presenceRests(session.run.instanceStatus, prevRt);
        const resting = presenceRests(status, nextRt);
        await this.recordResting(session, resting, nextRt?.updatedAtMillis);
        if (resting && !wasResting) await this.settleRunningEvaluationTraces(session);
        if (mbt.shouldClearActiveStallNotice(prevRt?.status ?? "", nextRt?.status ?? "", prevRt?.issue?.kind ?? "")) {
          mbt.postgresPortStateTakeStallNotice(this.state, session.run.instanceId);
        }
        await this.noticeStalledTurn(session, prevRt, nextRt);
        return output;
      }
      default: return this.dependencies.signals.publish(session, message);
    }
  }

  private async recordResting(session: Readonly<AgentInstanceRuntimeSession>, resting: boolean, runtimeUpdatedAt: number | undefined): Promise<void> {
    if (!this.dependencies.runtime.markResting) return;
    if (!mbt.postgresPortStateCheckResting(this.state, session.run.runId, session.run.instanceId, resting, runtimeUpdatedAt !== undefined, runtimeUpdatedAt ?? 0)) return;
    try {
      await this.dependencies.runtime.markResting({ runId: session.run.runId, channelId: session.run.channelId, ownerUserId: session.principal.ownerUserId, resting });
    } catch (error) {
      mbt.postgresPortStateClearResting(this.state, session.run.runId, session.run.instanceId);
      if (error instanceof ControlError && error.retryable === true) {
        console.warn("Run rest state could not be recorded", { runId: session.run.runId, code: error.code, errorClass: error.constructor.name });
        return;
      }
      captureServerErrorDiagnostic("runtime.idle_sleep.record_resting", error, { runId: session.run.runId });
    }
  }

  private async persistInstancePresentation(
    session: Readonly<AgentInstanceRuntimeSession>,
    presentation: AgentInstancePresentation | undefined,
    catalogReported = false, parametersReported = false, status?: string, observeQuota = true,
  ): Promise<void> {
    const canonical = sanitizeAgentInstancePresentation(presentation);
    const durableShield = shieldJson(normalizeAgentInstanceDurablePresentation(canonical), "{}");
    const plan = mbt.postgresPortStatePlanPresentationPersist(this.state, {
      atomicInstanceConnect: this.dependencies.atomicInstanceConnect === true,
      instanceId: session.run.instanceId, durableSnapshotJson: durableShield.json,
      machineOffline: Boolean(this.machineReachable && !this.machineReachable(session)),
      parametersReported, catalogReported,
      hasCanonicalModels: Boolean(canonical?.models?.length), hasCanonicalModelsObservedAt: Boolean(canonical?.modelsObservedAt),
      status: status ?? "", hasConnectionVersion: session.run.connectionVersion !== undefined,
      connectionVersion: session.run.connectionVersion ?? 0, hasPresenceSequence: session.run.presenceSequence !== undefined,
      presenceSequence: session.run.presenceSequence ?? 0, runId: session.run.runId,
    });
    if (!plan.shouldPersist) return;
    const at = new Date().toISOString();
    const written = await this.dependencies.runtime.transition({
      commandId: runtimeCommandId("agent-instance-presentation", `${session.run.instanceId}:${at}`),
      kind: "instance_presentation", actorUserId: session.principal.ownerUserId,
      spaceId: session.principal.spaceId, channelId: session.principal.channelId, instanceId: session.run.instanceId,
      presentation: unshieldValue(JSON.parse(plan.snapshotJson), durableShield.shielded) as Record<string, unknown>,
      ...(plan.liveStatus ? { status: plan.liveStatus } : {}),
      ...(plan.hasOrdering ? { ordering: JSON.parse(plan.orderingJson) as Record<string, unknown> } : {}),
      ...(observeQuota ? {} : { observeQuota: false }), at,
    });
    mbt.postgresPortStateCommitPresentationDigest(this.state, session.run.instanceId, plan.digest, written.recorded !== false);
    if (written.record) this.dependencies.instanceRecords?.remember(parseInstanceRecord(written.record));
  }

  observeMachineReachability(reachable: (session: Readonly<AgentInstanceRuntimeSession>) => boolean): void { this.machineReachable = reachable; }
  observeBlockStatePublisher(publish: (frame: HumanChannelBlockStateMessage) => void, forget: (channelId: string, blockId: string) => void): void {
    this.publishBlockState = publish; this.forgetBlockState = forget;
  }
  async reproject(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    await this.persistInstancePresentation(session, session.presentation, false, false, session.run.instanceStatus, false);
  }

  async disconnected(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    mbt.postgresPortStateForgetInstance(this.state, session.run.instanceId, true);
    await this.scheduleOrAbortBlockStreamsOnDisconnect(session.run.instanceId);
    await this.settleRunningEvaluationTraces(session);
    await this.dependencies.signals.disconnected?.(session);
    let lastOfflineError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try { await this.persistTransportOffline(session); lastOfflineError = undefined; break; } catch (error) {
        const action = mbt.classifyTransportOfflineError(
          error instanceof DatabaseCircuitOpenError, error instanceof ControlError,
          error instanceof ControlError ? error.code : "", error instanceof ControlError ? error.retryable === true : false, attempt,
        );
        if (action === "ignore_expected_fence") { lastOfflineError = undefined; break; }
        lastOfflineError = error;
        if (action === "retry") { await new Promise((resolve) => setTimeout(resolve, 150)); continue; }
        break;
      }
    }
    if (lastOfflineError !== undefined) {
      captureServerErrorDiagnostic("agent.transport_offline_persist", lastOfflineError, { instanceId: session.run.instanceId, connectionVersion: session.run.connectionVersion });
    }
  }

  private async persistTransportOffline(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    const expectedVersion = session.run.connectionVersion;
    if (expectedVersion === undefined) return;
    await this.dependencies.runtime.transition(agentInstancePresenceCommand({
      atomicInstanceConnect: false, commandId: runtimeVersionedCommandId("agent-transport-offline", session.run.instanceId, expectedVersion),
      principal: session.principal, instanceId: session.run.instanceId, expectedVersion, at: new Date().toISOString(), status: "offline",
    }));
  }

  async connected(session: Readonly<AgentInstanceRuntimeSession>, deliver: (message: AgentInstanceServerMessage) => Promise<void>): Promise<void> {
    mbt.postgresPortStateForgetInstance(this.state, session.run.instanceId, false);
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    await this.dependencies.signals.connected?.(session, deliver);
    if (!this.dependencies.agentInbox) return;
    try {
      let afterInboxId: string | undefined;
      for (;;) {
        const pending = await this.dependencies.agentInbox.listPending({
          spaceId: session.principal.spaceId, channelId: session.run.channelId, instanceId: session.run.instanceId,
          requestId: `agent-inbox-replay:${session.run.instanceId}`.slice(0, 200), limit: 100, afterInboxId,
        });
        for (const entry of pending) {
          if (entry.channelId !== session.run.channelId) continue;
          const frame = inboxDelivery(agentInboxFrame(entry), session.clientCapabilities, session);
          if (frame) await deliver(frame);
        }
        if (pending.length < 100 || pending.at(-1)?.inboxId === afterInboxId) break;
        afterInboxId = pending.at(-1)?.inboxId;
      }
    } catch (error) {
      console.warn("Agent Inbox pending wake replay on connect failed", { instanceId: session.run.instanceId, channelId: session.run.channelId, error: error instanceof Error ? error.message : String(error) });
    }
  }

  private async authenticationBinding(
    token: string, connectMessage?: AgentInstanceConnectMessage,
    refreshSession?: Readonly<AgentInstanceRuntimeSession>, admit?: (ownerUserId: string) => void,
  ): Promise<{ user: AuthUser; principal: AgentInstanceRunPrincipal; run: AgentInstanceAuthorityRunBinding; presentation?: AgentInstancePresentation }> {
    let user: AuthUser;
    try { user = await this.dependencies.authenticate(token); } catch (error) {
      if (error instanceof InvalidAuthTokenError) throw new RuntimeClientOperationError("agent_run_credential_invalid");
      throw error;
    }
    if (!user.agentRun) throw new RuntimeClientOperationError("agent_run_credential_required");
    const principal = runPrincipal(user.agentRun);
    admit?.(principal.ownerUserId);
    const value = recordValue((await queryAgentInstanceRun(this.dependencies.runtime, { runId: principal.runId, ownerUserId: principal.ownerUserId })).run, "run");
    const metadata = recordValue(value.metadata, "run.metadata");
    if (typeof value.status !== "string" || !mbt.validateLiveRunStatus(value.status)) throw new RuntimeClientOperationError("agent_run_not_live");
    const wasStarting = value.status === "starting";
    const runCreatedAt = typeof value.createdAt === "string" && Number.isFinite(Date.parse(value.createdAt)) ? value.createdAt : undefined;
    const snapshotMismatch = liveRunAdmissionMismatches(snapshotLiveRunFromProductGateway(value), principal, LIVE_RUN_ROUTED_FIELDS)[0];
    if (snapshotMismatch) throw new RuntimeClientOperationError("agent_run_binding_mismatch", { source: "authority_snapshot", field: snapshotMismatch as typeof LIVE_RUN_ROUTED_FIELDS[number] });
    let instanceStatus = value.instanceStatus;
    if (refreshSession) {
      const rowVerNum = Number(value.instanceVersion);
      if (!mbt.validateRefreshClaim(refreshSession.run.connectionVersion !== undefined, refreshSession.run.connectionVersion ?? 0, refreshSession.run.instanceId, typeof value.instanceId === "string" ? value.instanceId : "", Number.isFinite(rowVerNum), Number.isFinite(rowVerNum) ? rowVerNum : 0)) {
        throw new AgentInstanceReconnectRequiredError("Agent Instance connection claim is missing or superseded; reconnect required");
      }
    }
    let connectionVersion = refreshSession?.run.connectionVersion ?? (connectMessage ? requiredNonnegativeInteger(value.instanceVersion, "run.instanceVersion") : undefined);
    if (mbt.shouldClaimConnectVersion(connectMessage !== undefined, this.dependencies.atomicInstanceConnect === true, typeof instanceStatus === "string" ? instanceStatus : "", typeof value.status === "string" ? value.status : "", typeof value.instanceId === "string" ? value.instanceId : "")) {
      const instanceId = String(value.instanceId).trim();
      const expectedVersion = requiredNonnegativeInteger(value.instanceVersion, "run.instanceVersion");
      const connectStarted = performance.now();
      try {
        const connected = await this.dependencies.runtime.transition(agentInstancePresenceCommand({
          atomicInstanceConnect: this.dependencies.atomicInstanceConnect === true,
          commandId: this.dependencies.atomicInstanceConnect ? runtimeCommandId("agent-connect", crypto.randomUUID()) : runtimeVersionedCommandId("agent-presence", instanceId, expectedVersion),
          principal, instanceId, expectedVersion, at: new Date().toISOString(),
        }));
        connectionVersion = requiredNonnegativeInteger(connected.entityVersion, "connect.entityVersion");
        if (connectionVersion < 1) throw new Error("Agent connection version is invalid");
        if (this.dependencies.atomicInstanceConnect) this.dependencies.observeAgentLaunchStage?.("instance_connect", "ok", performance.now() - connectStarted);
        const pushed = typeof value.channelId === "string" ? this.dependencies.invocationsChanged?.(value.channelId) : undefined;
        if (pushed) this.dependencies.runInBackground?.(pushed);
      } catch (error) {
        if (this.dependencies.atomicInstanceConnect) this.dependencies.observeAgentLaunchStage?.("instance_connect", "error", performance.now() - connectStarted);
        const pre = mbt.classifyConnectTransitionError(error instanceof ControlError, error instanceof ControlError ? error.code : "", error instanceof ControlError ? error.status : 0);
        if (pre.action === "client_error") throw new RuntimeClientOperationError(pre.errorCode as "agent_run_not_live" | "agent_instance_not_live");
        if (pre.action === "rethrow") throw error;
        const recovered = recordValue((await queryAgentInstanceRun(this.dependencies.runtime, { runId: principal.runId, ownerUserId: principal.ownerUserId })).run, "run");
        const hasRecVer = typeof recovered.instanceVersion === "number" && Number.isSafeInteger(recovered.instanceVersion);
        const recovery = mbt.evaluateConnectErrorRecovery(
          typeof recovered.status === "string" ? recovered.status : "", typeof recovered.instanceId === "string" ? recovered.instanceId : "",
          String(value.instanceId), typeof recovered.instanceStatus === "string" ? recovered.instanceStatus : "",
          hasRecVer, hasRecVer ? (recovered.instanceVersion as number) : 0, this.dependencies.atomicInstanceConnect === true, expectedVersion,
        );
        if (recovery.action === "client_error") throw new RuntimeClientOperationError(recovery.errorCode as "agent_run_not_live");
        if (recovery.action !== "recover") throw error;
        instanceStatus = recovery.recoveredStatus;
        connectionVersion = recovery.recoveredVersion;
        if (recovery.setRunStatusRunning) value.status = "running";
      }
      instanceStatus = "online";
      if (this.dependencies.atomicInstanceConnect) value.status = "running";
    }
    let initialJoinWatermark = connectMessage && wasStarting ? sanitizeRunLaunchContextWatermark(metadata.launchContextWatermark) : undefined;
    if (connectMessage && wasStarting && !initialJoinWatermark && !connectMessage.joinChannel?.editedAfter && this.dependencies.readLaunchWatermark) {
      initialJoinWatermark = sanitizeRunLaunchContextWatermark(await this.dependencies.readLaunchWatermark({ spaceId: principal.spaceId, runId: principal.runId }).catch(() => undefined));
    }
    const built = JSON.parse(mbt.buildAuthRunBindingJson(
      shieldJson(value, "{}").json, shieldJson(metadata, "{}").json, typeof instanceStatus === "string" ? instanceStatus : "",
      connectionVersion !== undefined, connectionVersion ?? 0,
      refreshSession?.run.presenceSequence !== undefined, refreshSession?.run.presenceSequence ?? 0, refreshSession?.run.connectionVersion ?? -1,
      typeof metadata.remoteRepo === "string" ? (repoSummonReference(metadata.remoteRepo) ?? "") : "",
      connectMessage && wasStarting ? (initialJoinWatermark?.snapshotAt ?? runCreatedAt ?? "") : "",
      initialJoinWatermark ? shieldJson(initialJoinWatermark).json : "",
    )) as { ok: true; run: AgentInstanceAuthorityRunBinding } | { ok: false; errorKind: string; errorMessage: string };
    if (!built.ok) {
      if (built.errorKind === "client") throw new RuntimeClientOperationError(built.errorMessage as "agent_run_not_live" | "agent_instance_not_live");
      throw new Error(built.errorMessage);
    }
    const run = built.run;
    const bindingMismatch = run.runId !== principal.runId ? "runId" : liveRunAdmissionMismatches(run, principal, LIVE_RUN_ROUTED_FIELDS)[0];
    if (bindingMismatch) throw new RuntimeClientOperationError("agent_run_binding_mismatch", { source: "authority_binding", field: bindingMismatch as "runId" | typeof LIVE_RUN_ROUTED_FIELDS[number] });
    const presentation = connectMessage ? initialAgentInstancePresentation({ message: connectMessage, runMetadata: metadata, workspace: value.workspace }) : undefined;
    return { user, principal, run, presentation };
  }

  private async settleRunningEvaluationTraces(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    const settle = this.dependencies.messages?.settleEvaluationTracesForInstance;
    if (!settle) return;
    try {
      await settle({ commandId: runtimeCommandId("agent-eval-settle", `${session.run.instanceId}:${Date.now()}`), channelId: session.run.channelId, actorInstanceId: session.run.instanceId, principal: { kind: "agent", id: session.principal.agentId } });
    } catch (error) {
      console.warn("Running evaluation traces could not be settled", { instanceId: session.run.instanceId, channelId: session.run.channelId, error: error instanceof Error ? error.message : String(error) });
    }
  }

  private async noticeStalledTurn(session: Readonly<AgentInstanceRuntimeSession>, previous: AgentRuntimeState | undefined, next: AgentRuntimeState | undefined): Promise<void> {
    const rawActive = mbt.postgresPortStateGetStallNotice(this.state, session.run.instanceId);
    const activeNotice = rawActive ? (unshieldValue(JSON.parse(rawActive), true) as ActiveStalledTurnNotice) : undefined;
    const notice = stalledTurnNotice({
      previous, next, channelId: session.run.channelId, instanceId: session.run.instanceId, now: Date.now(),
      address: `@${mbt.agentStreamAuthorLabel(session.principal.agentName, session.run.channelInstanceId ?? "")}`, activeNotice,
    });
    if (!notice || !next?.issue) return;
    const noticeId = runtimeCommandId("turn-stalled", notice.key);
    const payloads = JSON.parse(mbt.buildStallNoticePayloadsJson(
      session.run.channelId, session.run.instanceId, session.principal.ownerUserId, noticeId, notice.updateNoticeId ?? "",
      runtimeCommandId("turn-stalled-update", notice.key), runtimeCommandId("agent-append", noticeId),
      notice.address, notice.body, notice.sinceMillis, next.issue.sinceMillis, notice.minutes, notice.stalledTurns,
      notice.replyToMessageId ?? "", shieldJson(productAgentSystemNoticeSenderSnapshot(session.principal.ownerUserId)).json,
    )) as {
      updatePayload: Parameters<NonNullable<RuntimeMessages["updateSystemNotice"]>>[0];
      appendWithReply: Parameters<RuntimeMessages["append"]>[0];
      appendWithoutReply: Parameters<RuntimeMessages["append"]>[0];
      updatedStateJson: string; appendedStateJson: string;
    };
    try {
      if (notice.updateNoticeId && this.dependencies.messages.updateSystemNotice) {
        if (await this.dependencies.messages.updateSystemNotice(payloads.updatePayload) !== null) {
          mbt.postgresPortStateSetStallNotice(this.state, session.run.instanceId, payloads.updatedStateJson);
          return;
        }
      }
      const appendStalled = (replyToMessageId: string | undefined) => this.dependencies.messages.append(
        replyToMessageId ? payloads.appendWithReply : payloads.appendWithoutReply, { actorUserId: session.principal.ownerUserId },
      ).catch((error) => { if (!(error instanceof RuntimeAuthorityOperationError && error.committedIdentityConflict)) throw error; });
      await appendNoticeWithReplyFallback(appendStalled, notice.replyToMessageId, (error) =>
        error instanceof RuntimeAuthorityOperationError && error.status === 400 && error.authorityCode === "invalid_reply_target");
      mbt.postgresPortStateSetStallNotice(this.state, session.run.instanceId, payloads.appendedStateJson);
    } catch (error) { console.error("Stalled turn notice could not be posted", error); }
  }

  private async recoverActiveStallNotice(session: Readonly<AgentInstanceRuntimeSession>): Promise<void> {
    const recoveredAt = new Date().toISOString();
    const rawCmd = mbt.buildStallRecoveryCommandJson(
      this.state, session.run.instanceId, session.principal.ownerUserId,
      runtimeCommandId("turn-stalled-recovered", `${session.run.instanceId}:${recoveredAt}`), recoveredAt,
    );
    if (!rawCmd || !this.dependencies.messages.updateSystemNotice) return;
    await this.dependencies.messages.updateSystemNotice(unshieldValue(JSON.parse(rawCmd), true)).catch(() => undefined);
  }

  private async withdrawQuestion(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"harness_question_closed">): Promise<AuthorityOutput> {
    if (typeof message.cardRequestId !== "string" || !mbt.validateWithdrawQuestionId(message.cardRequestId)) throw new RuntimeClientOperationError("invalid_agent_message_fields");
    if (!this.dependencies.settleQuestionnaire) throw new Error("Questionnaire authority is unavailable");
    const cardMessageId = runtimeCommandId("message", message.cardRequestId);
    await this.dependencies.settleQuestionnaire(JSON.parse(mbt.buildWithdrawQuestionCommandJson(session.run.channelId, cardMessageId, session.run.instanceId, message.reason === "interrupted")));
    if (this.dependencies.withdrawHarnessQuestion) {
      await this.dependencies.withdrawHarnessQuestion({ channelId: session.run.channelId, cardMessageId, instanceId: session.run.instanceId }).catch(() => undefined);
    }
    return message.requestId ? { type: "pong", requestId: message.requestId, ts: new Date().toISOString() } : undefined;
  }

  private async settleQueuedSwitch(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_control_switch_applied">): Promise<AuthorityOutput> {
    if (typeof message.switchRequestId !== "string" || typeof message.selected !== "string" ||
        !mbt.validateSettleQueuedSwitch(message.switchRequestId, String(message.kind), message.selected)) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    await this.dependencies.settleQueuedControlSwitch?.({ session, message });
    return message.requestId ? { type: "pong", requestId: message.requestId, ts: new Date().toISOString() } : undefined;
  }

  private async reportParameterControl(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_parameter_control_result">): Promise<AuthorityOutput> {
    if (typeof message.sourceMessageId !== "string" || !mbt.validateParameterControlInput(message.channelId, session.run.channelId, message.sourceMessageId)) {
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    const label = mbt.agentStreamAuthorLabel(session.principal.agentName, session.run.channelInstanceId ?? "");
    const noticeText = parameterControlNotice(label, message);
    await this.dependencies.recordCommandResult?.(JSON.parse(mbt.buildParameterControlResultEntryJson(
      session.run.channelId, session.principal.spaceId, message.sourceMessageId, session.run.instanceId, noticeText,
    )));
    return undefined;
  }

  private async persistTurnFailureNotice(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_lifecycle">, noticeId: string | undefined): Promise<void> {
    if (!shouldPersistAgentTurnFailureNotice(message)) return;
    const refused = message.reason === AGENT_SIGNED_OUT_LIFECYCLE_REASON && this.dependencies.signedOutTurn
      ? await this.dependencies.signedOutTurn(session).catch((error: unknown) => { console.error("Signed-out harness could not be read for the turn-failure notice", error); return undefined; })
      : undefined;
    const credRefused = message.reason === AGENT_TURN_FAILURE_LIFECYCLE_REASON && isHarnessCredentialRefusalError(message.detail);
    if ((message.reason === AGENT_SIGNED_OUT_LIFECYCLE_REASON || credRefused) && this.dependencies.recordSignedOutTurn) {
      await this.dependencies.recordSignedOutTurn(session).catch((error: unknown) => console.error("Signed-out turn timestamp could not be recorded", error));
    }
    const command = agentTurnFailureAppendCommand({
      runId: session.principal.runId, instanceId: session.run.instanceId, executionKey: session.principal.executionKey,
      agentId: session.principal.agentId, agentName: session.principal.agentName, ownerUserId: session.principal.ownerUserId,
      channelId: message.channelId || session.principal.channelId, detail: message.detail, pendingTasks: message.pendingTasks,
      reason: message.reason, resetsAt: message.resetsAt,
      ...(refused ? { signedOut: refused.signedOut, ...(refused.summon ? { summon: refused.summon } : {}) } : {}),
      noticeId, senderSnapshot: agentMessagePresentation(session.presentation) ?? {},
    });
    if (!command) return;
    const usageLimited = isAgentUsageLimitLifecycle(message);
    const limit = usageLimited ? await this.holdUsageLimitedInstance(session, message, command.messageId) : undefined;
    if (mbt.shouldCheckRepeatBeforeAppend(usageLimited, limit?.usedUp ?? "") &&
        await this.dependencies.recordRepeat?.({ ownerUserId: session.principal.ownerUserId, command: command.payload })) return;
    try { await this.dependencies.messages.append(command.payload, { actorUserId: session.principal.ownerUserId }); } catch (error) {
      if (!(error instanceof RuntimeAuthorityOperationError && error.committedIdentityConflict)) { console.error("Agent turn-failure notice could not be committed", error); return; }
    }
    const target = usageLimitHandoffTarget(session.principal.agentName, session.run.channelInstanceId);
    const holdsNorn = usageLimited && limit?.usedUp !== "scope" && limit?.usedUp !== "unresolved" && Boolean(target) ? await this.holdsNornRequest(session) : false;
    const postAction = mbt.planTurnFailurePostCommit(usageLimited, limit?.usedUp ?? "", Boolean(target), holdsNorn);
    if (postAction === "offer_retry" && limit && limit.usedUp !== "account") await this.offerUsageLimitRetry(session, command.messageId, limit);
    else if (postAction === "handoff" && target) await this.handOffUsageLimitedInstance(session, command.messageId, target);
  }

  private async holdUsageLimitedInstance(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_lifecycle">, sourceMessageId: string): Promise<RegistrationUsageLimit | undefined> {
    const ids = await usageLimitHandoffIds(sourceMessageId);
    const billingRefusal = isAccountBillingRefusalError(message.detail);
    const inferredScope = agentModelEntry(session.presentation?.models, session.presentation?.model)?.quotaScopes?.map((s) => s.trim()).find(Boolean) ?? "";
    const hold = mbt.planUsageLimitHold(
      billingRefusal, billingRefusal && isScopedBillingRefusalError(message.detail),
      typeof message.quotaScope === "string", typeof message.quotaScope === "string" ? message.quotaScope : "",
      typeof message.quotaScopeReason === "string", typeof message.quotaScopeReason === "string" ? message.quotaScopeReason : "",
      inferredScope, typeof message.resetsAt === "string", typeof message.resetsAt === "string" ? message.resetsAt : "",
    );
    try {
      return await this.dependencies.runtime.holdUsageLimit({
        commandId: ids.commandId, actorUserId: session.principal.ownerUserId, channelId: session.run.channelId, sourceInstanceId: session.run.instanceId,
        ...(hold.hasResetsAt ? { resetsAt: hold.resetsAt } : {}), ...(hold.hasQuotaScope ? { quotaScope: hold.quotaScope } : {}),
        ...(hold.hasQuotaScopeReason ? { quotaScopeReason: hold.quotaScopeReason } : {}),
        ...(message.usage && typeof message.usage === "object" ? { usage: message.usage } : {}),
        ...(hold.billingRefusal ? { billingRefusal: true } : {}), ...(hold.scopedBillingRefusal ? { scopedBillingRefusal: true } : {}),
      });
    } catch (error) { console.error("Agent usage limit could not be recorded", error); return undefined; }
  }

  private async holdsNornRequest(session: Readonly<AgentInstanceRuntimeSession>): Promise<boolean> {
    return await this.dependencies.holdsNornRequest?.(session).catch((error: unknown) => { console.error("Norn requests of a usage-limited Run could not be read", error); return false; }) ?? false;
  }

  private async offerUsageLimitRetry(session: Readonly<AgentInstanceRuntimeSession>, sourceMessageId: string, limit: Exclude<RegistrationUsageLimit, { usedUp: "account" }>): Promise<void> {
    if (!this.dependencies.offerUsageLimitRetry) return;
    const model = session.presentation?.model ?? "";
    const row = session.presentation?.models?.find((e) => e.model === model || e.id === model);
    try {
      await this.dependencies.offerUsageLimitRetry({
        channelId: session.run.channelId, actorUserId: session.principal.ownerUserId, sourceMessageId,
        sourceMention: `@${mbt.agentStreamAuthorLabel(session.principal.agentName, session.run.channelInstanceId ?? "")}`,
        sourceRunId: session.principal.runId, sourceInstanceId: session.run.instanceId,
        model: { model, quotaScopes: limit.usedUp === "scope" ? [limit.scope] : row?.quotaScopes ?? [] },
      });
    } catch (error) { console.error("Agent usage-limit retry could not be offered", error); }
  }

  private async handOffUsageLimitedInstance(session: Readonly<AgentInstanceRuntimeSession>, sourceMessageId: string, target: { readonly target: string; readonly ordinal: number }): Promise<void> {
    if (!this.dependencies.handoffUsageLimitedInstance) return;
    const ids = await usageLimitHandoffIds(sourceMessageId);
    try {
      await this.dependencies.handoffUsageLimitedInstance({
        channelId: session.run.channelId, actorUserId: session.principal.ownerUserId, requestId: ids.commandId,
        target: target.target, ordinal: target.ordinal, instanceId: session.run.instanceId, sourceMessageId,
      });
    } catch (error) {
      if (!(error instanceof RuntimeAuthorityOperationError && error.committedIdentityConflict)) console.error("Agent usage-limit handoff could not be reconciled", error);
    }
  }

  private async appendMessage(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"channel_message">): Promise<AgentInstanceServerMessage> {
    if (!mbt.validateAgentAppendEnvelopeKeys(Object.keys(message))) throw new RuntimeClientOperationError("invalid_agent_message_fields");
    const appMetadata: Record<string, unknown> = { ...callerMessageMetadata(message.metadata), ...(message.appMentions?.length ? { appMentions: message.appMentions } : {}) };
    if (appMetadata.kind === HARNESS_QUESTIONNAIRE_KIND) appMetadata.xmatrixQuestionnaireInstanceId = session.run.instanceId;
    const messageId = runtimeCommandId("message", message.requestId);
    if (appMetadata.kind === HARNESS_QUESTIONNAIRE_KIND && this.dependencies.registerHarnessQuestion) {
      const requestKey = typeof appMetadata.requestKey === "string" && appMetadata.requestKey.trim() ? appMetadata.requestKey.trim() : undefined;
      const presentation = normalizeNornCardPresentation({ questions: appMetadata.questions });
      if (requestKey && presentation?.questions?.length) {
        const nornCard = await this.dependencies.registerHarnessQuestion({
          channelId: message.channelId, cardMessageId: messageId, ownerUserId: session.principal.ownerUserId,
          instanceId: session.run.instanceId, agentName: session.principal.agentName,
          ...(typeof appMetadata.harness === "string" ? { harness: appMetadata.harness } : {}),
          ...(typeof appMetadata.source === "string" ? { source: appMetadata.source } : {}),
          requestKey, questions: presentation.questions,
        }).catch(() => undefined);
        if (nornCard) appMetadata.nornRequest = nornCard;
      }
    }
    const residual = { ...(message.replyToMessageId ? { replyToMessageId: message.replyToMessageId } : {}), ...(Object.keys(appMetadata).length > 0 ? { appMetadata } : {}) };
    return this.appendAsRun(session, message.requestId, {
      messageId, commandPrefix: "agent-append", channelId: message.channelId, body: message.body,
      ...(Object.keys(residual).length > 0 ? { residual } : {}),
      ...(appMetadata.kind === HARNESS_QUESTIONNAIRE_KIND ? { waitsOnUserIds: [session.principal.ownerUserId] } : {}),
    });
  }

  private async appendActivity(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"channel_activity">): Promise<AgentInstanceServerMessage> {
    const envCheck = mbt.validateChannelActivityEnvelope({
      keys: Object.keys(message),
      hasAfter: message.afterMessageId !== undefined, afterRaw: typeof message.afterMessageId === "string" ? message.afterMessageId : "",
      hasUnder: message.underMessageId !== undefined, underRaw: typeof message.underMessageId === "string" ? message.underMessageId : "",
      hasMessageId: message.messageId !== undefined, messageIdRaw: typeof message.messageId === "string" ? message.messageId : "",
    });
    if (!envCheck.ok) {
      if (envCheck.errorReason) throw new RuntimeClientOperationError(envCheck.errorCode as "invalid_channel_activity", { reason: envCheck.errorReason, clientVersion: session.clientVersion });
      throw new RuntimeClientOperationError("invalid_agent_message_fields");
    }
    let activity;
    try { activity = normalizeChannelActivity(message.activity); } catch (error) {
      if (error instanceof ChannelActivityInvalid) {
        throw new RuntimeClientOperationError(error.reason === "plan_retired" ? "channel_activity_retired" : "invalid_channel_activity", { reason: error.reason, clientVersion: session.clientVersion });
      }
      throw error;
    }
    const clientMessageId = envCheck.clientMessageId || undefined;
    const messageId = clientMessageId ?? runtimeCommandId("activity", message.requestId);
    if (activity.kind === "work" && this.dependencies.messages.upsertEvaluationTrace) {
      await this.dependencies.messages.upsertEvaluationTrace({
        commandId: runtimeCommandId("agent-eval-trace", message.requestId), channelId: message.channelId,
        evaluationId: activity.evaluationId ?? clientMessageId ?? messageId,
        subjectBlockId: activity.subjectBlockId ?? (envCheck.underMessageId || envCheck.afterMessageId || null),
        actorInstanceId: session.run.instanceId, actorName: mbt.agentStreamAuthorLabel(session.principal.agentName, session.run.channelInstanceId ?? ""),
        principal: { kind: "agent", id: session.principal.agentId },
        turn: { turnId: activity.turnId ?? clientMessageId ?? messageId, startedAt: activity.startedAt, endedAt: activity.endedAt, steps: activity.steps, ...(activity.inProgress ? { inProgress: true as const } : {}) },
      });
      if (activity.steps.length > 0) await this.recoverActiveStallNotice(session);
      return { type: "channel_message_dispatched", requestId: message.requestId, messageId, channelId: message.channelId, recipients: [] };
    }
    if (activity.kind === "work" && clientMessageId && this.dependencies.messages.updateWorkActivity) {
      const updated = await this.dependencies.messages.updateWorkActivity({
        commandId: runtimeCommandId("agent-activity-update", message.requestId), channelId: message.channelId, messageId: clientMessageId,
        principal: { kind: "agent", id: session.principal.agentId, writeProof: { runId: session.principal.runId, instanceId: session.run.instanceId, executionKey: session.principal.executionKey } },
        activity,
      });
      if (updated !== null) {
        requiredNonnegativeInteger(updated.sequence, "update-work-activity.sequence");
        return { type: "channel_message_dispatched", requestId: message.requestId, messageId: clientMessageId, channelId: message.channelId, recipients: [] };
      }
    }
    const rt = session.presentation?.runtimeState;
    const placement = mbt.planActivityPlacement(activity.kind, envCheck.afterMessageId, envCheck.underMessageId, rt?.activeChannelId !== undefined, rt?.activeChannelId ?? "", message.channelId, rt?.activeMessageId ?? "");
    const actShield = shieldJson(activity);
    const payloads = JSON.parse(mbt.buildActivityAppendPayloadsJson(
      messageId, message.channelId, channelActivityLine(activity), CHANNEL_ACTIVITY_MESSAGE_KIND,
      CHANNEL_ACTIVITY_PROVENANCE, actShield.json, placement.effectiveAfterMessageId, envCheck.underMessageId,
    )) as { baseResidualJson: string; fallbackResidualJson: string; body: string; afterMessageId?: string; underMessageId?: string };
    let appended: AgentInstanceServerMessage;
    let inferredPositionFailed = false;
    try {
      appended = await this.appendAsRun(session, message.requestId, {
        messageId, commandPrefix: "agent-activity", channelId: message.channelId, body: payloads.body, messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND,
        residual: unshieldValue(JSON.parse(payloads.baseResidualJson), actShield.shielded),
        ...(payloads.afterMessageId ? { afterMessageId: payloads.afterMessageId } : {}),
        ...(payloads.underMessageId ? { underMessageId: payloads.underMessageId } : {}),
      });
    } catch (error) {
      if (placement.inferredAfterMessageId && error instanceof RuntimeAuthorityOperationError && error.authorityCode === "invalid_position_target") {
        inferredPositionFailed = true;
        appended = await this.appendAsRun(session, message.requestId, {
          messageId, commandPrefix: "agent-activity", channelId: message.channelId, body: payloads.body, messageKind: CHANNEL_ACTIVITY_MESSAGE_KIND,
          residual: unshieldValue(JSON.parse(payloads.fallbackResidualJson), actShield.shielded),
        });
      } else throw error;
    }
    if (activity.kind === "pull_request" && this.dependencies.pullRequestOpened) {
      const subscribed = this.dependencies.pullRequestOpened({
        spaceId: session.principal.spaceId, channelId: message.channelId, ownerUserId: session.principal.ownerUserId,
        repository: activity.repository, number: activity.number, commandId: messageId, subscriberInstanceId: session.run.instanceId,
        ...(!inferredPositionFailed && placement.prAnchorUnder ? { underMessageId: placement.prAnchorUnder } : {}),
      }).catch((error: unknown) => reportPullRequestSubscriptionFailure("subscribe", error));
      if (this.dependencies.runInBackground) this.dependencies.runInBackground(subscribed);
      else await subscribed;
    }
    return appended;
  }

  private async appendAsRun(
    session: Readonly<AgentInstanceRuntimeSession>, requestId: string | undefined,
    input: { messageId: string; commandPrefix: string; channelId: string; body: string; messageKind?: string; afterMessageId?: string; underMessageId?: string; residual?: Record<string, unknown>; waitsOnUserIds?: string[] },
  ): Promise<AgentInstanceServerMessage> {
    const bodyShield = shieldJson(input.body);
    const snapShield = shieldJson(agentMessagePresentation(session.presentation) ?? {}, "{}");
    const resShield = input.residual ? shieldJson(input.residual, "{}") : { json: "", shielded: false };
    const cmdJson = mbt.buildAppendAsRunCommandJson(
      runtimeCommandId(input.commandPrefix, input.messageId), input.messageId, input.channelId,
      JSON.parse(bodyShield.json) as string, input.messageKind ?? "", input.afterMessageId ?? "", input.underMessageId ?? "",
      session.principal.agentId, session.principal.runId, session.principal.executionKey, session.run.instanceId,
      snapShield.json, resShield.json, input.waitsOnUserIds ?? [],
    );
    const result = await this.dependencies.messages.append(
      unshieldValue(JSON.parse(cmdJson), bodyShield.shielded || snapShield.shielded || resShield.shielded),
      { actorUserId: session.principal.ownerUserId, senderRunId: session.principal.runId },
    );
    requiredNonnegativeInteger(result.sequence, "append-message.sequence");
    await this.recoverActiveStallNotice(session);
    return { type: "channel_message_dispatched", requestId, messageId: input.messageId, channelId: input.channelId, recipients: [] };
  }

  private cancelPendingDisconnectStreamAbort(instanceId: string): void {
    const pending = this.pendingDisconnectStreamAborts.get(instanceId);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingDisconnectStreamAborts.delete(instanceId);
    pending.resolve();
  }

  private async scheduleOrAbortBlockStreamsOnDisconnect(instanceId: string): Promise<void> {
    if (!mbt.blockStreamHasActive(this.streamRegistry, instanceId) || !this.dependencies.blockStream) return;
    const graceMs = this.dependencies.disconnectStreamAbortGraceMs ?? AGENT_DISCONNECT_STREAM_ABORT_GRACE_MS;
    this.cancelPendingDisconnectStreamAbort(instanceId);
    if (graceMs <= 0) { await this.releaseActiveBlockStreams(instanceId, "disconnect"); return; }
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

  private async releaseActiveBlockStreams(instanceId: string, reason: "disconnect" | "unregister"): Promise<void> {
    this.cancelPendingDisconnectStreamAbort(instanceId);
    if (!this.dependencies.blockStream) return;
    const streams = mbt.blockStreamTakeAllForInstance(this.streamRegistry, instanceId);
    if (streams.length === 0) return;
    await Promise.all(streams.map(async (tracked) => {
      if (reason === "disconnect") this.forgetBlockState?.(tracked.channelId, tracked.blockId);
      const res = await this.dependencies.blockStream!.abort({ channelId: tracked.channelId, blockId: tracked.blockId, ownerId: instanceId }).catch(() => undefined);
      if (res?.stateFrame) {
        mbt.blockStreamRecordLiveRev(this.streamRegistry, tracked.blockId, res.stateFrame.liveRev);
        if (reason === "unregister") this.publishBlockState?.(res.stateFrame);
      }
    }));
  }

  private blockStreamResultMessage(input: {
    readonly requestId?: string; readonly channelId: string; readonly blockId: string;
    readonly action: "open" | "close" | "abort"; readonly ok: boolean;
    readonly entityVersion?: number; readonly sequence?: number; readonly body?: string; readonly notice?: string;
    readonly code?: string; readonly error?: string;
  }): AgentInstanceServerMessage {
    const bodyShield = typeof input.body === "string" ? shieldJson(input.body) : { json: "\"\"", shielded: false };
    const noticeShield = typeof input.notice === "string" ? shieldJson(input.notice) : { json: "\"\"", shielded: false };
    const raw = mbt.buildBlockStreamResultJson({
      requestId: input.requestId ?? "", channelId: input.channelId, blockId: input.blockId, action: input.action, ok: input.ok,
      hasEntityVersion: typeof input.entityVersion === "number", entityVersion: input.entityVersion ?? 0,
      hasSequence: typeof input.sequence === "number", sequence: input.sequence ?? 0,
      hasBody: typeof input.body === "string", body: typeof input.body === "string" ? (JSON.parse(bodyShield.json) as string) : "",
      hasNotice: typeof input.notice === "string", notice: typeof input.notice === "string" ? (JSON.parse(noticeShield.json) as string) : "",
      code: input.code ?? "", error: input.error ?? "",
    });
    return unshieldValue(JSON.parse(raw), bodyShield.shielded || noticeShield.shielded) as AgentInstanceServerMessage;
  }

  private async handleBlockStreamOpen(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"block_stream_open">): Promise<AgentInstanceServerMessage | undefined> {
    const parsed = parseAgentBlockStreamOpen(message);
    if (!parsed) return this.blockStreamResultMessage({ requestId: message.requestId, channelId: message.channelId, blockId: typeof message.blockId === "string" ? message.blockId : "", action: "open", ok: false, code: "invalid_block_stream_open", error: "Invalid block_stream_open frame" });
    if (!this.dependencies.blockStream) return this.blockStreamResultMessage({ requestId: parsed.requestId, channelId: parsed.channelId, blockId: parsed.blockId, action: "open", ok: false, code: "block_stream_unavailable", error: "Block stream DO port is unavailable" });
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const parsedShield = shieldJson(parsed);
    const sessShield = shieldJson(session);
    const plan = JSON.parse(mbt.buildBlockStreamOpenPlanJson(this.streamRegistry, sessShield.json, parsedShield.json, Date.now())) as {
      openRequest: Parameters<typeof openLiveChannelBlockStream>[1];
      authorLabel: string; senderJson: string; principalJson: string; hasSince: boolean; since: number; minLiveRev: number;
    };
    const res = await this.dependencies.blockStream.open(unshieldValue(plan.openRequest, parsedShield.shielded || sessShield.shielded));
    if (res.ok) {
      mbt.blockStreamCommitOpen(this.streamRegistry, {
        instanceId: session.run.instanceId, channelId: parsed.channelId, blockId: parsed.blockId, mode: parsed.mode,
        authorLabel: plan.authorLabel, placementJson: parsed.placement ? shieldJson(parsed.placement).json : "",
        fromJson: plan.senderJson, hasSince: plan.hasSince, since: plan.since,
        hasBaseBody: parsed.baseBody !== undefined, baseBody: parsed.baseBody ?? "",
        hasExpectedEntityVersion: parsed.expectedEntityVersion !== undefined, expectedEntityVersion: parsed.expectedEntityVersion ?? 0,
        principalJson: plan.principalJson, initialText: parsed.initialText ?? "",
        hasStateFrameLiveRev: res.stateFrame !== undefined, stateFrameLiveRev: res.stateFrame?.liveRev ?? 0,
        minLiveRev: plan.minLiveRev, maxBodyBytes: BLOCK_STREAM_BODY_MAX_BYTES,
      });
      if (res.stateFrame) this.publishBlockState?.(res.stateFrame);
    }
    return !parsed.requestId && res.ok ? undefined : this.blockStreamResultMessage({ requestId: parsed.requestId, channelId: parsed.channelId, blockId: parsed.blockId, action: "open", ok: res.ok, code: res.code, error: res.error });
  }

  private async handleBlockStreamDelta(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"block_stream_delta">): Promise<AgentInstanceServerMessage | undefined> {
    const parsed = parseAgentBlockStreamDelta(message);
    if (!parsed || !this.dependencies.blockStream) return undefined;
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const res = await this.dependencies.blockStream.delta({ channelId: parsed.channelId, blockId: parsed.blockId, ownerId: session.run.instanceId, seq: parsed.seq, append: parsed.append });
    const effect = mbt.blockStreamHandleDeltaResult(this.streamRegistry, {
      instanceId: session.run.instanceId, channelId: parsed.channelId, blockId: parsed.blockId, seq: parsed.seq, appendText: parsed.append,
      resOk: res.ok, resDuplicate: res.duplicate === true, resCode: res.code ?? "",
      hasStateFrame: res.stateFrame !== undefined, stateFrameLiveRev: res.stateFrame?.liveRev ?? 0, maxBodyBytes: BLOCK_STREAM_BODY_MAX_BYTES,
    });
    if (effect.action === "publish" && res.stateFrame) { this.publishBlockState?.(res.stateFrame); return undefined; }
    if (effect.action === "reopen") {
      const reopenReq = unshieldValue(JSON.parse(mbt.buildBlockStreamReopenRequestJson(
        session.run.instanceId, effect.reopenChannelId, effect.reopenBlockId, effect.reopenAuthorLabel, effect.reopenMode,
        effect.reopenInitialText, true, effect.reopenInitialSeq, effect.hasBaseBody, effect.reopenBaseBody,
        effect.hasExpectedEntityVersion, effect.reopenExpectedEntityVersion, effect.reopenPlacementJson, effect.reopenFromJson,
        effect.hasSince, effect.reopenSince, effect.reopenMinLiveRev, effect.reopenPrincipalJson,
      )), true) as Parameters<typeof openLiveChannelBlockStream>[1];
      const reopened = await this.dependencies.blockStream.open(reopenReq);
      if (reopened.ok) {
        mbt.blockStreamCommitDeltaReopen(this.streamRegistry, session.run.instanceId, parsed.blockId, effect.reopenInitialText, parsed.seq, reopened.stateFrame !== undefined, reopened.stateFrame?.liveRev ?? 0, effect.reopenMinLiveRev);
        if (reopened.stateFrame) this.publishBlockState?.(reopened.stateFrame);
      }
    }
    return undefined;
  }

  private async handleBlockStreamClose(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"block_stream_close">): Promise<AgentInstanceServerMessage> {
    const parsed = parseAgentBlockStreamClose(message);
    if (!parsed) return this.blockStreamResultMessage({ requestId: message.requestId, channelId: message.channelId, blockId: typeof message.blockId === "string" ? message.blockId : "", action: "close", ok: false, code: "invalid_block_stream_close", error: "Invalid block_stream_close frame" });
    if (!this.dependencies.blockStream) return this.blockStreamResultMessage({ requestId: parsed.requestId, channelId: parsed.channelId, blockId: parsed.blockId, action: "close", ok: false, code: "block_stream_unavailable", error: "Block stream DO port is unavailable" });
    const guard = mbt.blockStreamCheckCloseGuards(typeof parsed.finalBody === "string", typeof parsed.finalBody === "string" && containsRawSayMarker(parsed.finalBody), parsed.launch === true, typeof parsed.finalBody === "string" ? summonMentions(parsed.finalBody).length : 0);
    if (!guard.allowed) {
      if (mbt.blockStreamUntrack(this.streamRegistry, session.run.instanceId, parsed.blockId)) this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
      const aborted = await this.dependencies.blockStream.abort({ channelId: parsed.channelId, blockId: parsed.blockId, ownerId: session.run.instanceId }).catch(() => undefined);
      if (aborted?.stateFrame) this.publishBlockState?.(aborted.stateFrame);
      return this.blockStreamResultMessage({ requestId: parsed.requestId, channelId: parsed.channelId, blockId: parsed.blockId, action: "close", ok: false, code: guard.code, error: guard.error });
    }
    this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const parsedShield = shieldJson(parsed);
    const sessShield = shieldJson(session);
    const presShield = shieldJson(agentMessagePresentation(session.presentation) ?? {}, "{}");
    const metaShield = parsed.metadata ? shieldJson(callerMessageMetadata(parsed.metadata), "{}") : { json: "{}", shielded: false };
    const closePayload = unshieldValue(JSON.parse(mbt.buildBlockStreamClosePayloadJson(
      sessShield.json, parsedShield.json, presShield.json, metaShield.json,
      runtimeCommandId("agent-stream-create", parsed.requestId), runtimeCommandId("agent-stream-edit", parsed.requestId),
    )), parsedShield.shielded || sessShield.shielded || presShield.shielded || metaShield.shielded) as Parameters<typeof closeLiveChannelBlockStream>[1];
    let res = await this.dependencies.blockStream.close(closePayload);
    const recovery = mbt.blockStreamPrepareCloseRecovery(this.streamRegistry, session.run.instanceId, parsed.blockId, parsed.channelId, res.ok, res.code ?? "", parsed.finalBody !== undefined, parsed.finalBody ?? "", BLOCK_STREAM_BODY_MAX_BYTES);
    if (recovery.shouldReopen) {
      const reopenReq = unshieldValue(JSON.parse(mbt.buildBlockStreamReopenRequestJson(
        session.run.instanceId, recovery.channelId, recovery.blockId, recovery.authorLabel, recovery.mode,
        recovery.initialText, false, 0, recovery.hasBaseBody, recovery.baseBody,
        recovery.hasExpectedEntityVersion, recovery.expectedEntityVersion, recovery.placementJson, recovery.fromJson,
        recovery.hasSince, recovery.since, recovery.minLiveRev, recovery.principalJson,
      )), true) as Parameters<typeof openLiveChannelBlockStream>[1];
      if ((await this.dependencies.blockStream.open(reopenReq)).ok) res = await this.dependencies.blockStream.close(closePayload);
    }
    const finish = mbt.blockStreamFinishClose(this.streamRegistry, session.run.instanceId, parsed.blockId, res.ok, res.code ?? "", res.stateFrame !== undefined, res.stateFrame?.liveRev ?? 0);
    if (finish.cancelDisconnectAbort) this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    if (finish.recoverStallNotice) await this.recoverActiveStallNotice(session);
    if (finish.publishStateFrame && res.stateFrame) this.publishBlockState?.(res.stateFrame);
    return this.blockStreamResultMessage({ requestId: parsed.requestId, channelId: parsed.channelId, blockId: parsed.blockId, action: "close", ok: res.ok, entityVersion: res.entityVersion, sequence: res.sequence, body: res.body, notice: res.notice, code: res.code, error: res.error });
  }

  private async handleBlockStreamAbort(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"block_stream_abort">): Promise<AgentInstanceServerMessage | undefined> {
    const parsed = parseAgentBlockStreamAbort(message);
    if (!parsed || !this.dependencies.blockStream) return undefined;
    if (mbt.blockStreamUntrack(this.streamRegistry, session.run.instanceId, parsed.blockId)) this.cancelPendingDisconnectStreamAbort(session.run.instanceId);
    const res = await this.dependencies.blockStream.abort({ channelId: parsed.channelId, blockId: parsed.blockId, ownerId: session.run.instanceId });
    if (res.stateFrame) {
      mbt.blockStreamRecordLiveRev(this.streamRegistry, parsed.blockId, res.stateFrame.liveRev);
      this.publishBlockState?.(res.stateFrame);
    }
    return parsed.requestId ? this.blockStreamResultMessage({ requestId: parsed.requestId, channelId: parsed.channelId, blockId: parsed.blockId, action: "abort", ok: res.ok, code: res.code, error: res.error }) : undefined;
  }

  private async acknowledgeInboxWake(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"agent_inbox_ack">): Promise<undefined> {
    if (!this.dependencies.agentInbox) throw new Error("Agent inbox authority is unavailable");
    const check = mbt.validateInboxAckInput(message.channelId, session.run.channelId, session.run.instanceId, typeof message.inboxId === "string" ? message.inboxId : "");
    if (!check.ok) throw new RuntimeClientOperationError("invalid_agent_message_fields");
    await this.dependencies.agentInbox.acknowledge({ spaceId: session.principal.spaceId, channelId: session.run.channelId, instanceId: session.run.instanceId, inboxId: check.trimmedInboxId, requestId: check.requestId });
    return undefined;
  }

  private async acknowledgeMessage(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"channel_message_ack">): Promise<undefined> {
    if (legacyInboxAck(message)) return this.acknowledgeInboxWake(session, { type: "agent_inbox_ack", channelId: message.channelId, inboxId: message.messageId });
    const sequence = requiredNonnegativeInteger(message.sequence, "channel_message_ack.sequence");
    await this.dependencies.messages.acknowledge({ commandId: runtimeCommandId("agent-ack", `${session.run.instanceId}:${message.channelId}:${sequence}`), channelId: message.channelId, sequence, principal: { kind: "agent", id: session.principal.agentId } });
    return undefined;
  }

  private async emitJoinBirthMetric(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"join_channel">, result: AuthorityOutput): Promise<void> {
    for (const metricJson of mbt.planJoinBirthMetricsJson(message.afterSequence !== undefined, message.historyLimit ?? 0, extractObservabilityJson(result))) {
      await this.emitHistoryMetric(session, message.channelId, metricJson);
    }
  }

  private async emitReplayMetric(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"replay_channel_history">, result: AuthorityOutput): Promise<void> {
    const frames = Array.isArray(result) ? result : result ? [result] : [];
    const replayed = frames.filter((f) => f && typeof f === "object" && (f as { type?: string }).type === "channel_history_replay") as Array<{ message?: { sequence?: number } }>;
    const sequences = replayed.map((f) => f.message?.sequence).filter((v): v is number => Number.isSafeInteger(v));
    await this.emitHistoryMetric(session, message.channelId, mbt.planReplayMetricJson(message.historyLimit ?? 0, message.afterSequence ?? 0, extractObservabilityJson(result), replayed.length, sequences.length ? Math.max(...sequences) : 0));
  }

  private async emitHistoryMetric(session: Readonly<AgentInstanceRuntimeSession>, channelId: string, metadataJson: string): Promise<void> {
    const cells = this.dependencies.runtimeCells?.(session.principal.ownerUserId) ?? [];
    if (cells.length === 0) return;
    const body = mbt.buildHistoryObservableEventJson(crypto.randomUUID(), session.principal.ownerUserId, session.principal.agentId, session.principal.agentName, channelId, metadataJson, new Date().toISOString());
    try {
      await Promise.all(cells.map((cell) => cell.fetch(new Request("https://relay-runtime/internal/product-human/observable-event", { method: "POST", headers: { "content-type": "application/json" }, body }))));
    } catch { /* Best-effort observability. */ }
  }

  private async unregister(session: Readonly<AgentInstanceRuntimeSession>, requestId?: string): Promise<AgentInstanceServerMessage> {
    const run = recordValue((await queryAgentInstanceRun(this.dependencies.runtime, { runId: session.run.runId, ownerUserId: session.principal.ownerUserId })).run, "run");
    const metadata = recordValue(run.metadata, "run.metadata");
    const expectedVersion = requiredNonnegativeInteger(session.run.connectionVersion, "connectionVersion");
    if (expectedVersion < 1) throw new Error("Agent connection version is invalid");
    await this.dependencies.runtime.transition(JSON.parse(mbt.buildUnregisterTransitionJson(
      runtimeVersionedCommandId("agent-unregister", session.run.instanceId, expectedVersion),
      session.principal.ownerUserId, new Date().toISOString(), session.principal.spaceId,
      session.run.channelId, session.run.instanceId, expectedVersion, agentInstanceUnregisterIsTerminal(metadata),
    )));
    mbt.postgresPortStateForgetInstance(this.state, session.run.instanceId, true);
    await this.releaseActiveBlockStreams(session.run.instanceId, "unregister");
    await this.settleRunningEvaluationTraces(session);
    await this.dependencies.signals.disconnected?.(session);
    return { type: "unregistered", requestId };
  }
}

function runPrincipal(v: AgentRunPrincipal): AgentInstanceRunPrincipal {
  return { ownerUserId: v.ownerUserId, agentId: v.agentId, agentName: v.agentName, spaceId: v.spaceId, runId: v.runId, executionKey: v.executionKey, channelId: v.channelId, machineId: v.machineId, hostId: v.hostId };
}

function connectedAgent(user: AuthUser, principal: AgentInstanceRunPrincipal, run: AgentInstanceAuthorityRunBinding, message: AgentInstanceConnectMessage, presentation?: AgentInstancePresentation): SerializedAgent {
  const ctxShield = shieldJson(message.runContext ?? {}, "{}");
  const summaryShield = shieldJson(agentSummaryPresentation(presentation), "{}");
  const presShield = presentation ? shieldJson(presentation, "{}") : { json: "", shielded: false };
  const raw = mbt.buildConnectedAgentJson({
    agentId: principal.agentId, instanceId: run.instanceId, channelInstanceId: run.channelInstanceId ?? "",
    ownerUserId: principal.ownerUserId, agentName: principal.agentName, runtimeKind: requiredString(message.runtime.kind, "runtime.kind"),
    email: user.email, runId: principal.runId, executionKey: principal.executionKey, channelId: principal.channelId,
    machineId: run.machineId, hostId: run.hostId, cwd: run.cwd ?? "", instanceStatus: run.instanceStatus,
    nowIso: new Date().toISOString(), runContextJson: ctxShield.json, summaryPresentationJson: summaryShield.json, presentationJson: presShield.json,
  });
  return unshieldValue(JSON.parse(raw), ctxShield.shielded || summaryShield.shielded || presShield.shielded) as SerializedAgent;
}

function extractObservabilityJson(result: AuthorityOutput): string {
  if (!result || typeof result !== "object") return "";
  const obs = (result as { observability?: unknown }).observability;
  return obs && typeof obs === "object" ? shieldJson(obs, "").json : "";
}

function requireMethods(value: object, methods: readonly string[], label: string): void {
  for (const method of methods) {
    if (typeof (value as Record<string, unknown>)[method] !== "function") throw new Error(`${label} is incomplete: ${method} is required`);
  }
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} is required`);
  return value.trim();
}

function requiredNonnegativeInteger(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || Number(value) < 0) throw new Error(`${field} is invalid`);
  return Number(value);
}

function classifiedTurnFailure(message: Message<"agent_lifecycle">): Message<"agent_lifecycle"> {
  if (shouldPersistAgentTurnFailureNotice(message)) message = { ...message, detail: safeAgentFailureDetail(message.detail) };
  if (message.layer !== AGENT_TURN_FAILURE_LIFECYCLE_LAYER || message.status !== AGENT_TURN_FAILURE_LIFECYCLE_STATUS || message.reason !== AGENT_TURN_FAILURE_LIFECYCLE_REASON) return message;
  const limit = agentUsageLimitFromError(message.detail);
  return limit ? { ...message, reason: AGENT_USAGE_LIMIT_LIFECYCLE_REASON, ...(limit.resetsAt && !message.resetsAt ? { resetsAt: limit.resetsAt } : {}) } : message;
}

function turnFailureLifecycle(channelId: string, error: string): Message<"agent_lifecycle"> {
  return classifiedTurnFailure({
    type: "agent_lifecycle", channelId, layer: AGENT_TURN_FAILURE_LIFECYCLE_LAYER,
    status: AGENT_TURN_FAILURE_LIFECYCLE_STATUS, reason: AGENT_TURN_FAILURE_LIFECYCLE_REASON,
    detail: safeAgentFailureDetail(error), snapshot: { run: "failed", process: "online" },
  });
}

export function parameterControlNotice(
  label: string,
  result: Pick<Message<"agent_parameter_control_result">, "parameter" | "action" | "current" | "pending" | "choices" | "notice" | "error">,
): string {
  const bound = (v: unknown) => typeof v === "string" ? boundAgentTurnFailureDetail(v) : "";
  return mbt.formatParameterControlNotice({
    label, action: result.action, parameter: bound(result.parameter), current: bound(result.current),
    pending: bound(result.pending), choices: Array.isArray(result.choices) ? result.choices.slice(0, 25).map(bound) : [],
    notice: bound(result.notice), error: bound(result.error),
  });
}
