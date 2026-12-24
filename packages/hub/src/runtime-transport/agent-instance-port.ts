import * as mbt from "#mbt/agent_ports";
import { loadDocumentWindows, needsDocumentWindow, renderAgentTurnMessage, type ReadDocumentWindows } from "../agent-turn-message";
import { SWITCH_CONTINUATION_FRAME_CAPABILITY } from "../product-agent-model-effort";
import { inboxDelivery } from "./inbox-delivery";
import { plainDeliveryRecord } from "./delivery-record";
import {
  AGENT_RUNTIME_LIVE_OUTPUT,
  AGENT_RUNTIME_TURN_INTERRUPT,
  type AgentInstanceClientMessage,
  type AgentInstanceConnectMessage,
  type AgentInstanceServerMessage,
  type AgentTurnInterruptOutcome,
} from "@xmatrix/protocol/connections/agent-instance";
import {
  AGENT_SIGNED_OUT_LIFECYCLE_REASON,
  AGENT_TURN_FAILURE_LIFECYCLE_REASON,
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE,
  computeEditCursorSpan,
  crossChannelReplyRelay,
  inferClientReleaseChannel,
  isAgentTurnFailureLifecycle,
  isHarnessCredentialRefusalError,
  isLiveAgentStatus,
  normalizeClientPlatform,
  routingModelEffortOptions,
  routingModelOptionNamed,
  routingModelOptions,
  sanitizeAgentInstancePresentation,
  isQuietMessage,
  isSpaceLiveSourceMetadata,
  type AgentStatus,
  type ChannelMessage,
  type ClientPlatform,
  type ClientReleaseChannel,
  type LiveAgentStatus,
  type MessageSender,
} from "@xmatrix/protocol";
import { shieldJson, unshieldValue } from "../mbt-json";
import { AgentInstanceConnectionController, type AgentInstanceConnectionPort } from "../connections/agent-instance/controller";
import { RuntimeClientOperationError, runtimeOperationFailure, type RuntimeFailureStage } from "./runtime-operation-failure";
import {
  admissionGate,
  closedIfRefused,
  daemonClientCompatibility as agentInstanceCompatibility,
  refuseConnect,
  RuntimeSocketRefused,
  type RuntimeSocketAdmit,
} from "./runtime-socket-admission";
import { RuntimeSocketState, type OrderedSocketConcurrencyGate } from "./ordered-socket-dispatch";
import {
  parseAgentInstanceHibernationAttachment,
  serializeAgentInstanceHibernationAttachment,
  type AgentInstanceHibernationAttachment,
} from "./agent-instance-hibernation";
import {
  AGENT_HOST_TRACE_MAX_EVENTS,
  AGENT_HOST_TRACE_PAGE_MAX_BYTES,
  AGENT_HOST_TRACE_REQUEST_TIMEOUT_MS,
  agentHostTraceWaitMs,
  AgentHostTraceRequestBudget,
  sanitizeAgentHostTraceHistory,
  unavailableAgentHostTrace,
  type AgentHostTraceBinding,
  type AgentHostTraceReadRequest,
  type AgentHostTraceReadResult,
} from "../agent-host-trace";
import {
  agentChannelMessageDeliveryIntent,
  agentChannelMessageRequestsInterrupt,
  agentChannelMessageMaySteer,
  channelMessage,
  messageAddressesRecipient,
} from "./channel-message-frame";
import { isChannelMessageUpdate } from "./channel-update-delivery";
import { mergeAgentInstancePresentation, type AgentInstancePresentation } from "./agent-instance-presentation";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<AgentInstanceClientMessage, { type: Type }>;

export const AGENT_INSTANCE_CONTROL_SWITCH_TIMEOUT_MS = 30_000;
export const AGENT_INSTANCE_TURN_INTERRUPT_TIMEOUT_MS = 15_000;
export const AGENT_INSTANCE_STARTING_SWITCH_WAIT_MS = 15_000;
export const REPROJECT_MACHINE_CONCURRENCY = 2;

class ConcurrencyGate implements OrderedSocketConcurrencyGate {
  private active = 0;
  private readonly waiters: Array<() => void> = [];
  constructor(private readonly limit: number) {}
  acquire(): Promise<() => void> {
    const grant = (): (() => void) => {
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const next = this.waiters.shift();
        if (next) next();
        else this.active -= 1;
      };
    };
    if (this.active < this.limit) { this.active += 1; return Promise.resolve(grant()); }
    return new Promise((resolve) => { this.waiters.push(() => resolve(grant())); });
  }
}

export interface AgentInstanceRunPrincipal {
  ownerUserId: string; agentId: string; agentName: string; spaceId: string;
  runId: string; executionKey: string; channelId: string; machineId: string; hostId: string;
}

export interface AgentInstanceAuthorityRunBinding {
  runId: string; agentId: string; instanceId: string; executionKey: string;
  channelId: string; machineId: string; hostId: string;
  status: "starting" | "running"; instanceStatus: LiveAgentStatus;
  connectionVersion?: number; presenceSequence?: number; channelInstanceId?: string;
  cwd?: string; repository?: string; initialJoinSince?: string;
  initialJoinWatermark?: { snapshotAt: string; contentRevision?: number; snapshotFromSequence?: number; editedVersions?: Record<string, number> };
}

export interface AgentInstanceAuthorityAuthentication {
  principal: AgentInstanceRunPrincipal;
  run: AgentInstanceAuthorityRunBinding;
  presentation?: AgentInstancePresentation;
  connected: Extract<AgentInstanceServerMessage, { type: "agent_instance_connected" }>;
}

export interface AgentInstanceRuntimeSession {
  principal: AgentInstanceRunPrincipal; run: AgentInstanceAuthorityRunBinding;
  connectedAt: string; lastSeenAt: string;
  clientVersion?: string; clientPlatform?: ClientPlatform; clientReleaseChannel?: ClientReleaseChannel;
  clientProtocolVersion?: number; clientCapabilities?: string[]; presentation?: AgentInstancePresentation;
}

export interface AgentInstanceControlSwitchBinding {
  kind: "model" | "effort" | "interrupt";
  ownerUserId: string; agentId: string; runId: string; instanceId: string; requestId: string;
}

export interface AgentInstanceControlSwitchResult {
  value?: string; error?: string; interruptedTurn?: boolean; queued?: boolean;
  interruptOutcome?: AgentTurnInterruptOutcome; executionId?: string;
}

export interface AgentInstanceTurnInterruptOutcome {
  status: AgentTurnInterruptOutcome | "no_instance";
  instanceId?: string; mentionTarget?: string; executionId?: string; message?: string;
}

export type AgentInstanceControlSwitchOutcome = import("../product-agent-model-effort").ProductAgentControlOutcome;

type AgentInstanceAuthorityMessage = Exclude<AgentInstanceClientMessage,
  AgentInstanceConnectMessage | Message<"ping"> | Message<"refresh_auth"> | Message<"live_output">>;

export interface AgentInstanceLiveOutputHandler {
  frame(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"live_output">): void;
  wantedForMs(channelId: string): number;
  clearAgent?(instanceId: string, channelId: string): void;
}

export interface AgentInstanceSocketBackend {
  readDocumentWindows?: ReadDocumentWindows;
  awaitControlResult?(binding: AgentInstanceControlSwitchBinding, timeoutMs: number): Promise<AgentInstanceControlSwitchResult>;
  authenticate(message: AgentInstanceConnectMessage, admit?: (ownerUserId: string) => void): Promise<AgentInstanceAuthorityAuthentication>;
  refresh(token: string, session: Readonly<AgentInstanceRuntimeSession>): Promise<AgentInstanceRunPrincipal>;
  execute(session: Readonly<AgentInstanceRuntimeSession>, message: AgentInstanceAuthorityMessage): Promise<AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined>;
  connected?(session: Readonly<AgentInstanceRuntimeSession>, deliver: (message: AgentInstanceServerMessage) => Promise<void>): void | Promise<void>;
  disconnected?(session: Readonly<AgentInstanceRuntimeSession>, details: { code?: number; reason?: string; wasClean?: boolean }): void | Promise<void>;
  observeMachineReachability?(reachable: (session: Readonly<AgentInstanceRuntimeSession>) => boolean): void;
  observeBlockStatePublisher?(publish: (frame: import("@xmatrix/protocol").HumanChannelBlockStateMessage) => void, forget: (channelId: string, blockId: string) => void): void;
  reproject?(session: Readonly<AgentInstanceRuntimeSession>): Promise<void>;
}

export class AgentInstanceReconnectRequiredError extends Error {}

export class AgentInstanceRuntimeTransport {
  readonly controller: AgentInstanceConnectionController;
  private readonly sockets: RuntimeSocketState<AgentInstanceRuntimeSession, AgentInstanceServerMessage>;
  private readonly reportWaiters = new Set<(session: Readonly<AgentInstanceRuntimeSession>) => void>();
  private readonly backend: AgentInstanceSocketBackend;
  private readonly authenticationSubject = "Agent Instance";
  private readonly traceRegistry = mbt.traceRegistryCreate();
  private readonly pendingTraceRequests = new Map<string, {
    binding: AgentHostTraceBinding; request: AgentHostTraceReadRequest;
    timer: ReturnType<typeof setTimeout>; resolves: Array<(result: AgentHostTraceReadResult) => void>;
  }>();
  private readonly traceRequestBudget = new AgentHostTraceRequestBudget();
  private readonly socketIds = new WeakMap<WebSocket, number>();
  private nextSocketId = 1;
  private readonly dirtyAttachments = new WeakSet<WebSocket>();
  private readonly reprojectGate = new ConcurrencyGate(REPROJECT_MACHINE_CONCURRENCY);
  private readonly pendingReproject = new WeakSet<WebSocket>();
  private readonly editWakeTrackers = new WeakMap<WebSocket, ReturnType<typeof mbt.editWakeTrackerCreate>>();
  private readonly signedOutInstances = new Set<string>();

  constructor(
    backend: AgentInstanceSocketBackend,
    private readonly traceRequestTimeoutMs = AGENT_HOST_TRACE_REQUEST_TIMEOUT_MS,
    private readonly onPresenceChange?: AgentInstancePresenceChangeHandler,
    private readonly onClientNetworkSample?: AgentInstanceClientNetworkSampleHandler,
    private readonly admit?: RuntimeSocketAdmit,
    private readonly liveOutput?: AgentInstanceLiveOutputHandler,
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {
    this.backend = backend;
    this.sockets = new RuntimeSocketState(
      "Agent Instance",
      (requestId, message, failure) => ({ type: "error", requestId, message, ...(failure ? { failure } : {}) }),
      async (session, details) => {
        if (agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) return;
        this.signedOutInstances.delete(session.run.instanceId);
        console.info("Agent transport disconnected", {
          instanceId: session.run.instanceId, runId: session.run.runId,
          code: details.code, wasClean: details.wasClean, connectionVersion: session.run.connectionVersion,
        });
        await this.backend.disconnected?.(session, details);
        if (agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) return;
        await this.onPresenceChange?.({ reason: "disconnect", session });
      },
    );
    const port: AgentInstanceConnectionPort = {
      ...this.sockets.endpointPort(),
      connect: (ws, message) => this.sockets.ordered.schedule(this.connect(ws, message)),
      ping: (ws, requestId) => { this.sockets.sendOutput(ws, { type: "pong", requestId, ts: new Date().toISOString() }); },
      refreshAuth: (ws, message) => this.sockets.ordered.schedule(this.refresh(ws, message)),
      dispatch: (ws, message) => {
        if (mbt.shouldIgnoreDispatchFrame(message.type, message.type === "event_publish" ? message.eventType : "")) return;
        this.sockets.ordered.schedule(this.dispatch(ws, message));
      },
      liveOutput: (ws, message) => { const s = this.sockets.get(ws); if (s) this.liveOutput?.frame(s, message); },
      traceHistoryResult: (ws, message) => this.sockets.ordered.schedule(Promise.resolve().then(() => this.completeTraceHistory(ws, message))),
    };
    this.controller = new AgentInstanceConnectionController(port);
  }

  private socketIdOf(ws: WebSocket): number {
    let id = this.socketIds.get(ws);
    if (id === undefined) { id = this.nextSocketId++; this.socketIds.set(ws, id); }
    return id;
  }

  private editWakeTrackerOf(ws: WebSocket) {
    let t = this.editWakeTrackers.get(ws);
    if (!t) { t = mbt.editWakeTrackerCreate(); this.editWakeTrackers.set(ws, t); }
    return t;
  }

  private socketTargetMetas(entries: ReadonlyArray<readonly [WebSocket, AgentInstanceRuntimeSession]>, capability?: string) {
    return entries.map(([, s], sessionIndex) => ({
      sessionIndex, runId: s.run.runId, instanceId: s.run.instanceId,
      ownerUserId: s.principal.ownerUserId, channelId: s.run.channelId,
      hasCapability: capability ? s.clientCapabilities?.includes(capability) === true : true,
    }));
  }

  session(ws: WebSocket): Readonly<AgentInstanceRuntimeSession> | undefined { return this.sockets.get(ws); }
  consumeAttachmentDirty(ws: WebSocket): boolean { return this.dirtyAttachments.delete(ws); }
  hibernationAttachment(ws: WebSocket): AgentInstanceHibernationAttachment | undefined {
    const s = this.sockets.get(ws);
    return s ? serializeAgentInstanceHibernationAttachment(s) : undefined;
  }

  rehydrate(ws: WebSocket, value: unknown): boolean {
    const attachment = parseAgentInstanceHibernationAttachment(value);
    if (!attachment) return false;
    const compat = agentInstanceCompatibility(attachment.session.clientVersion, attachment.session.clientProtocolVersion);
    const entries = Array.from(this.sockets.entries());
    const decision = mbt.planRehydrateAction(
      compat.compatible,
      compat.compatible ? closedIfRefused(ws, this.admit, attachment.session.principal.ownerUserId) : false,
      compat.compatible ? this.hasNewerConnection(attachment.session.run) : false,
      attachment.session.run.instanceId, attachment.session.run.machineId,
      entries.map(([, s]) => s.run.instanceId), entries.map(([, s]) => s.run.machineId), entries.map(([s]) => s === ws),
    );
    if (decision.action === "close_upgrade") {
      ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
      this.keepAlive?.((async () => {
        if (agentInstanceHasLiveReplacement(this.liveSessions(), attachment.session.run.instanceId)) return;
        await this.backend.disconnected?.(attachment.session, { code: CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, reason: "Client upgrade required", wasClean: false });
        await this.onPresenceChange?.({ reason: "disconnect", session: attachment.session });
      })().catch(() => undefined));
      return true;
    }
    if (decision.action === "refused") return true;
    if (decision.action === "close_superseded") { ws.close(1000, "Replaced by newer authenticated connection"); return true; }
    for (const idx of decision.replaceIndices) {
      const oldSocket = entries[idx]![0];
      this.failTraceRequestsForSocket(oldSocket);
      this.sockets.remove(oldSocket);
      oldSocket.close(1000, "Replaced by exact host hibernation restore");
    }
    this.sockets.restore(ws, attachment.session);
    void this.bindLiveDelivery(ws, attachment.session);
    return true;
  }

  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }
  handleClose(ws: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void> {
    this.failTraceRequestsForSocket(ws);
    return this.sockets.ordered.run(ws, "close", () => this.controller.socket.handleClose(ws, code, reason, wasClean), false);
  }
  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    const { type, dispatch } = this.controller.prepareFrame(ws, frame);
    const lane = mbt.classifyInboundFrameLane(type ?? "") as "preview" | "report" | "ordered";
    return this.sockets.ordered.run(ws, type ?? "frame", dispatch, true, lane);
  }
  liveSessions(): readonly Readonly<AgentInstanceRuntimeSession>[] {
    return Array.from(this.sockets.entries(), ([, s]) => s);
  }

  reprojectMachine(selected: (session: Readonly<AgentInstanceRuntimeSession>) => boolean): Promise<void> {
    const tasks: Promise<void>[] = [];
    for (const [ws, session] of this.sockets.entries()) {
      if (!selected(session) || this.pendingReproject.has(ws)) continue;
      this.pendingReproject.add(ws);
      const task = this.sockets.ordered.enqueue(ws, "reproject_machine", async () => {
        this.pendingReproject.delete(ws);
        if (this.sockets.get(ws) !== session) return;
        session.run.presenceSequence = (session.run.presenceSequence ?? 0) + 1;
        await this.backend.reproject?.(session);
        const attachment = this.hibernationAttachment(ws);
        if (attachment) ws.serializeAttachment?.(attachment);
        await this.onPresenceChange?.({ reason: "update", session });
      }, true, this.reprojectGate).catch((error: unknown) => {
        this.pendingReproject.delete(ws);
        console.warn("Agent Instance machine reachability fanout failed", runtimeOperationFailure(error));
      });
      this.keepAlive?.(task);
      tasks.push(task);
    }
    return Promise.allSettled(tasks).then(() => undefined);
  }

  deliverChannelMessage(
    input: AgentChannelLiveDeliveryInput,
    options?: { onAttentionDelivery?: (delivery: AgentAttentionDeliveryEvent) => void },
  ): AgentChannelLiveDeliveryResult | Promise<AgentChannelLiveDeliveryResult> {
    const read = this.backend.readDocumentWindows;
    if (read && needsDocumentWindow(input) && !isQuietMessage(input.metadata) && !isSpaceLiveSourceMetadata(input.metadata) &&
        (input.deliveryKind !== "update" || input.wakeAllLiveAgents || input.wakeSubscriberInstanceIds?.length)) {
      const entries = Array.from(this.sockets.entries());
      const agentIds = mbt.planDocumentWindowRecipients({
        channelId: input.channelId, isUpdate: input.deliveryKind === "update",
        wakeAllLiveAgents: input.wakeAllLiveAgents === true, wakeOnlyTargetedSubscribers: input.wakeOnlyTargetedSubscribers === true,
        hasWakeSubscribers: input.wakeSubscriberInstanceIds !== undefined,
        wakeSubscriberInstanceIds: input.wakeSubscriberInstanceIds ? [...input.wakeSubscriberInstanceIds] : [],
        ...fromFields(input.from), hasEditedBy: input.editedBy !== undefined, ...editedByFields(input.editedBy),
        sessions: entries.map(([, s], index) => sessionFanoutMeta(s, index)),
      });
      return Promise.all(agentIds.map(async (agentId) => [agentId, (await loadDocumentWindows(read, input.channelId, agentId, [input.messageId])).get(input.messageId)] as const))
        .then((loaded) => this.fanOutChannelMessage(input, options, new Map(loaded)));
    }
    return this.fanOutChannelMessage(input, options);
  }

  private fanOutChannelMessage(
    input: AgentChannelLiveDeliveryInput,
    options?: { onAttentionDelivery?: (delivery: AgentAttentionDeliveryEvent) => void },
    documents?: ReadonlyMap<string, readonly ChannelMessage[] | undefined>,
  ): AgentChannelLiveDeliveryResult {
    const message = channelMessage({ ...input, from: messageSenderFromDelivery(input.from) });
    if (!message || (input.deliveryKind === "update" && !isChannelMessageUpdate(message))) {
      return { matched: 0, delivered: 0, interrupted: 0 };
    }
    const channelId = message.channelId;
    const relay = crossChannelReplyRelay(input.metadata);
    const entries = Array.from(this.sockets.entries());
    const plans = mbt.planChannelMessageFanout({
      channelId, isUpdate: input.deliveryKind === "update",
      ...fromFields(input.from), hasEditedBy: input.editedBy !== undefined, ...editedByFields(input.editedBy),
      relayRequesterInstanceId: relay?.requesterInstanceId ?? "", relayReplierInstanceId: relay?.replierInstanceId ?? "",
      isQuiet: isQuietMessage(message.metadata), isSpaceLiveSource: isSpaceLiveSourceMetadata(message.metadata),
      hasWakeSubscribers: input.wakeSubscriberInstanceIds !== undefined,
      wakeSubscriberInstanceIds: input.wakeSubscriberInstanceIds ? [...input.wakeSubscriberInstanceIds] : [],
      hasAttentionTargets: input.attentionTargetInstanceIds !== undefined,
      attentionTargetInstanceIds: input.attentionTargetInstanceIds ? [...input.attentionTargetInstanceIds] : [],
      wakeAllLiveAgents: input.wakeAllLiveAgents === true, wakeOnlyTargetedSubscribers: input.wakeOnlyTargetedSubscribers === true,
      sessions: entries.map(([, s], index) => sessionFanoutMeta(s, index, message)),
    });
    let matched = 0, delivered = 0, interrupted = 0;
    const interruptedInstances: AgentInterruptedInstance[] = [];
    const wokenInstanceIds: string[] = [];
    const workDeliveredInstanceIds: string[] = [];
    const connectedInstances: AgentConnectedLiveInstance[] = [];
    const seenConnected = new Set<string>();
    const recordConnected = (p: (typeof plans)[number]) => {
      if (seenConnected.has(p.instanceId)) return;
      seenConnected.add(p.instanceId);
      connectedInstances.push({
        instanceId: p.instanceId, status: p.effectiveStatus,
        ...(p.channelInstanceId ? { channelInstanceId: p.channelInstanceId } : {}),
        ...(p.lastSeenAt ? { lastSeenAt: p.lastSeenAt } : {}),
        ...(p.connectedAt ? { connectedAt: p.connectedAt } : {}),
      });
    };
    const renderPrompt = (session: AgentInstanceRuntimeSession) => renderAgentTurnMessage(message, {
      instanceId: session.run.instanceId,
      agentId: session.principal.agentId,
      openQuestionsForSender: input.openQuestionsByInstance?.[session.run.instanceId],
      document: documents?.get(session.principal.agentId),
    }, new Date().toISOString());

    for (const plan of plans) {
      const [socket, session] = entries[plan.sessionIndex]!;
      const suppressSignedOutWork = this.signedOutInstances.has(plan.instanceId) && !plan.explicitlyAddressed;
      matched += 1;
      if (plan.isUpdate) {
        try {
          this.sockets.send(socket, { type: "channel_message_updated", channelId, message });
          delivered += 1;
          recordConnected(plan);
          if (!suppressSignedOutWork && plan.shouldWakeOnUpdate && this.acceptEditWakeDelivery(socket, message)) {
            this.sockets.send(socket, {
              type: "channel_message_received", message, prompt: renderPrompt(session), ackRequired: true,
              ...(plan.interruptRequested ? { interruptRequested: true as const } : {}),
              ...(plan.steerAllowed ? { steerAllowed: true as const } : {}),
            });
            wokenInstanceIds.push(plan.instanceId);
            workDeliveredInstanceIds.push(plan.instanceId);
            if (plan.interruptRequested) interrupted += 1;
            if (plan.cancelsActiveTurn) interruptedInstances.push({ instanceId: plan.instanceId, agentName: plan.agentName, ...(plan.channelInstanceId ? { channelInstanceId: plan.channelInstanceId } : {}) });
            if (plan.emitAttentionOnWork) {
              const span = typeof input.previousBody === "string" && input.previousBody !== message.body ? computeEditCursorSpan(input.previousBody, message.body) : undefined;
              options?.onAttentionDelivery?.({ instanceId: plan.instanceId, ...(plan.actorName ? { actorName: plan.actorName } : {}), blockId: message.messageId, ...(span ? { charOffset: span.charOffset, charEnd: span.charEnd } : {}), source: "work_delivery" });
            }
          }
        } catch { /* Offline clients repair from authoritative history. */ }
        continue;
      }
      const deliveryIntent = suppressSignedOutWork ? "context" : plan.deliveryIntent;
      const interruptRequested = suppressSignedOutWork ? false : plan.interruptRequested;
      const steerAllowed = suppressSignedOutWork ? false : plan.steerAllowed;
      const cancelsActiveTurn = suppressSignedOutWork ? false : plan.cancelsActiveTurn;
      const targetedWork = suppressSignedOutWork ? false : plan.targetedWork;
      try {
        this.sockets.send(socket, {
          type: "channel_message_received", message, prompt: renderPrompt(session), ackRequired: true,
          ...(deliveryIntent === "context" ? { deliveryIntent: "context" as const } : {}),
          ...(interruptRequested ? { interruptRequested: true as const } : {}),
          ...(steerAllowed ? { steerAllowed: true as const } : {}),
        });
        delivered += 1;
        recordConnected(plan);
        if (deliveryIntent === "work") {
          workDeliveredInstanceIds.push(plan.instanceId);
          if (plan.emitAttentionOnWork) options?.onAttentionDelivery?.({ instanceId: plan.instanceId, ...(plan.actorName ? { actorName: plan.actorName } : {}), blockId: message.messageId, source: "work_delivery" });
        }
        if (targetedWork) wokenInstanceIds.push(plan.instanceId);
        if (interruptRequested) interrupted += 1;
        if (cancelsActiveTurn) interruptedInstances.push({ instanceId: plan.instanceId, agentName: plan.agentName, ...(plan.channelInstanceId ? { channelInstanceId: plan.channelInstanceId } : {}) });
      } catch { /* Best-effort live fanout. */ }
    }
    const inv = input.reportLiveDeliveryInventory === true;
    return {
      matched, delivered, interrupted,
      ...(interruptedInstances.length ? { interruptedInstances } : {}),
      ...(wokenInstanceIds.length ? { wokenInstanceIds } : {}),
      ...(inv && workDeliveredInstanceIds.length ? { workDeliveredInstanceIds } : {}),
      ...(inv && connectedInstances.length ? { connectedInstances } : {}),
    };
  }

  wantLiveOutput(channelId: string, forMs: number): number {
    const entries = Array.from(this.sockets.entries());
    let told = 0;
    for (const idx of mbt.findWantLiveOutputTargets(channelId, forMs, this.socketTargetMetas(entries, AGENT_RUNTIME_LIVE_OUTPUT))) {
      const [ws, session] = entries[idx]!;
      if (this.tellLiveOutputWanted(ws, session, forMs)) told += 1;
    }
    return told;
  }

  private tellLiveOutputWanted(ws: WebSocket, session: Readonly<AgentInstanceRuntimeSession>, forMs: number): boolean {
    if (forMs <= 0 || !session.clientCapabilities?.includes(AGENT_RUNTIME_LIVE_OUTPUT)) return false;
    try { this.sockets.send(ws, { type: "live_output_wanted", channelId: session.run.channelId, forMs }); return true; } catch { return false; }
  }

  deliverTurnRetry(input: { runId: string; instanceId: string; ownerUserId: string; channelId: string; message: Extract<AgentInstanceServerMessage, { type: "agent_turn_retry_decision" }> }): boolean {
    const entries = Array.from(this.sockets.entries());
    const idx = mbt.findUniqueTurnRetryTarget(input.message.action, input.message.input !== undefined, input.runId, input.instanceId, input.ownerUserId, input.channelId, this.socketTargetMetas(entries, "agent_turn_retry"));
    if (idx < 0) return false;
    this.sockets.send(entries[idx]![0], input.message);
    return true;
  }

  deliverSwitchContinuation(input: { channelId: string; instanceId: string; requestIds: string[]; prompt: string }): boolean {
    const entries = Array.from(this.sockets.entries());
    const idx = mbt.findUniqueSwitchContinuationTarget(input.channelId, input.instanceId, this.socketTargetMetas(entries, SWITCH_CONTINUATION_FRAME_CAPABILITY));
    if (idx < 0) return false;
    this.sockets.send(entries[idx]![0], { type: "agent_switch_continuation", ...input });
    return true;
  }

  deliverAgentInboxWake(input: { channelId: string; instanceId: string; wake: Extract<AgentInstanceServerMessage, { type: "agent_inbox_wake" }> }): { delivered: boolean; unsupported: boolean } {
    const entries = Array.from(this.sockets.entries());
    const indices = mbt.findInboxWakeTargets(input.channelId, input.instanceId, input.wake.channelId, this.socketTargetMetas(entries));
    let delivered = 0;
    for (const idx of indices) {
      const [socket, session] = entries[idx]!;
      const frame = inboxDelivery(input.wake, session.clientCapabilities, session);
      if (!frame) continue;
      try { this.sockets.send(socket, frame); delivered += 1; } catch { /* Reconnect replays from data.agent_inbox. */ }
    }
    return { delivered: delivered > 0, unsupported: indices.length > 0 && delivered === 0 };
  }

  async switchInstanceControl(input: {
    channelId: string; target: string; kind: "model" | "effort"; value?: string;
    reportedModels?: unknown[]; awaitStarting?: boolean; startingWaitMs?: number; includeSwitchReceipt?: boolean;
  }): Promise<AgentInstanceControlSwitchOutcome> {
    const resolveCandidates = () => {
      const entries = Array.from(this.sockets.entries());
      return mbt.matchControlSwitchTarget(input.channelId, input.target, entries.map(([, s], sessionIndex) => ({
        sessionIndex, channelId: s.run.channelId, agentId: s.principal.agentId,
        agentName: s.principal.agentName, channelInstanceId: s.run.channelInstanceId ?? "",
      }))).map((idx) => entries[idx]!);
    };
    let candidates = resolveCandidates();
    if (candidates.length === 0 && input.awaitStarting) {
      await new Promise<void>((resolve) => {
        const waiter = () => { if (resolveCandidates().length > 0) done(); };
        const timer = setTimeout(() => done(), input.startingWaitMs ?? AGENT_INSTANCE_STARTING_SWITCH_WAIT_MS);
        const done = () => { clearTimeout(timer); this.reportWaiters.delete(waiter); resolve(); };
        this.reportWaiters.add(waiter);
      });
      candidates = resolveCandidates();
    }
    if (candidates.length !== 1) return { status: "no_instance" };
    const [socket, live] = candidates[0]!;
    const session = live.presentation?.models?.length || !input.reportedModels?.length ? live
      : { ...live, presentation: { ...live.presentation, models: sanitizeAgentInstancePresentation({ models: input.reportedModels })?.models } };
    const catalog = routingModelOptions(session.presentation?.models);
    const options = input.kind === "model" ? catalog.map((o) => o.model) : routingModelEffortOptions(catalog, session.presentation?.pendingModel ?? session.presentation?.model);
    const current = input.kind === "model" ? session.presentation?.model : session.presentation?.effort;
    const matchedModel = input.kind === "model" && input.value ? (catalog.find((o) => routingModelOptionNamed(o, input.value!))?.model ?? "") : "";
    const selection = mbt.resolveControlSwitchOption(input.kind, input.target, input.value !== undefined, input.value ?? "", matchedModel, options, typeof this.backend.awaitControlResult === "function");
    if (selection.outcome === "catalog") return { status: "catalog", options, ...(current ? { current } : {}) };
    if (selection.outcome === "error") return { status: "error", message: selection.message };
    const requestId = crypto.randomUUID();
    const pending = this.backend.awaitControlResult!({ kind: input.kind, ownerUserId: session.principal.ownerUserId, agentId: session.principal.agentId, runId: session.principal.runId, instanceId: session.run.instanceId, requestId }, AGENT_INSTANCE_CONTROL_SWITCH_TIMEOUT_MS);
    try {
      this.sockets.send(socket, input.kind === "model"
        ? { type: "agent_model_switch_requested", requestId, model: selection.selected }
        : { type: "agent_effort_switch_requested", requestId, effort: selection.selected });
    } catch (error) {
      void pending.catch(() => undefined);
      return { status: "error", message: error instanceof Error ? error.message : String(error) };
    }
    let result: AgentInstanceControlSwitchResult;
    try { result = await pending; } catch (error) {
      return { status: "error", message: error instanceof Error ? error.message : String(error) };
    }
    return JSON.parse(mbt.evaluateControlSwitchResultJson({
      instanceId: session.run.instanceId, requestId, selected: selection.selected, current: current ?? "",
      hasOptions: options.length > 0, includeSwitchReceipt: Boolean(input.includeSwitchReceipt),
      hasValue: result.value !== undefined, value: result.value ?? "",
      hasError: result.error !== undefined, error: result.error ?? "",
      interruptedTurn: Boolean(result.interruptedTurn), queued: Boolean(result.queued),
    })) as AgentInstanceControlSwitchOutcome;
  }

  async interruptInstanceTurn(input: { channelId: string; instanceIds: readonly string[]; reason?: string; timeoutMs?: number }): Promise<AgentInstanceTurnInterruptOutcome[]> {
    const entries = Array.from(this.sockets.entries());
    const plans = mbt.planTurnInterruptTargets(
      input.channelId, input.instanceIds,
      entries.map(([, s], sessionIndex) => ({
        sessionIndex, channelId: s.run.channelId, instanceId: s.run.instanceId,
        agentName: s.principal.agentName, channelInstanceId: s.run.channelInstanceId ?? "",
        supportsInterrupt: s.clientCapabilities?.includes(AGENT_RUNTIME_TURN_INTERRUPT) === true,
      })),
      typeof this.backend.awaitControlResult === "function",
    );
    if (plans.length === 0) return [];
    return Promise.all(plans.map(async (plan): Promise<AgentInstanceTurnInterruptOutcome> => {
      if (plan.action === "unsupported" || plan.action === "error") {
        return { status: plan.action, instanceId: plan.instanceId, mentionTarget: plan.mentionTarget, message: plan.message };
      }
      const [socket, session] = entries[plan.sessionIndex]!;
      const requestId = crypto.randomUUID();
      const pending = this.backend.awaitControlResult!(
        { kind: "interrupt", ownerUserId: session.principal.ownerUserId, agentId: session.principal.agentId, runId: session.principal.runId, instanceId: plan.instanceId, requestId },
        input.timeoutMs ?? AGENT_INSTANCE_TURN_INTERRUPT_TIMEOUT_MS,
      );
      try {
        this.sockets.send(socket, { type: "agent_turn_interrupt_requested", requestId, channelId: input.channelId, ...(input.reason ? { reason: input.reason } : {}) });
      } catch (error) {
        void pending.catch(() => undefined);
        return { status: "error", instanceId: plan.instanceId, mentionTarget: plan.mentionTarget, message: error instanceof Error ? error.message : String(error) };
      }
      let result: AgentInstanceControlSwitchResult;
      try { result = await pending; } catch {
        return { status: "error", instanceId: plan.instanceId, mentionTarget: plan.mentionTarget, message: mbt.formatTurnInterruptTimeoutMessage(plan.mentionTarget) };
      }
      const ev = mbt.evaluateTurnInterruptResult(result.interruptOutcome !== undefined, result.interruptOutcome ?? "", result.executionId ?? "", result.error ?? "");
      if (ev.shouldClearLiveOutput) this.liveOutput?.clearAgent?.(plan.instanceId, input.channelId);
      return { status: ev.status as AgentTurnInterruptOutcome, instanceId: plan.instanceId, mentionTarget: plan.mentionTarget, ...(ev.executionId ? { executionId: ev.executionId } : {}), ...(ev.message ? { message: ev.message } : {}) };
    }));
  }

  requestTraceHistory(instanceId: string, { maxEvents, since, before, receivedOrder, waitMs: requestedWaitMs }: AgentHostTraceReadRequest): Promise<AgentHostTraceReadResult> {
    const candidates = Array.from(this.sockets.entries()).filter(([, s]) => s.run.instanceId === instanceId);
    const waitMs = agentHostTraceWaitMs({ since, before, waitMs: requestedWaitMs });
    const plan = mbt.traceRegistryPlanRequest(this.traceRegistry, {
      instanceId, matchingCount: candidates.length, socketId: candidates.length === 1 ? this.socketIdOf(candidates[0]![0]) : -1,
      maxEvents, maxAllowedEvents: AGENT_HOST_TRACE_MAX_EVENTS,
      hasSince: Boolean(since), since: since ?? "", hasBefore: Boolean(before), before: before ?? "",
      waitMs, receivedOrder: receivedOrder === true,
    });
    if (plan.action === "expired") return Promise.resolve({ availability: "expired", complete: false, events: [], reason: "host_expired" });
    if (plan.action === "offline") return Promise.resolve(unavailableAgentHostTrace("host_offline"));
    if (plan.action === "coalesce") {
      const pending = this.pendingTraceRequests.get(plan.coalescedRequestId);
      if (pending) {
        if (!this.traceRequestBudget.tryJoin(plan.coalescedRequestId)) return Promise.resolve(unavailableAgentHostTrace("host_overloaded"));
        return new Promise((resolve) => pending.resolves.push(resolve));
      }
    }
    const [targetSocket, session] = candidates[0]!;
    const requestId = crypto.randomUUID();
    if (!this.traceRequestBudget.tryStart(instanceId, requestId) &&
        !(this.retireOldestTraceWait(instanceId) && this.traceRequestBudget.tryStart(instanceId, requestId))) {
      return Promise.resolve(unavailableAgentHostTrace("host_overloaded"));
    }
    const { wire, binding } = JSON.parse(mbt.buildTraceRequestWireJson(
      requestId, instanceId, plan.boundedMaxEvents, AGENT_HOST_TRACE_PAGE_MAX_BYTES,
      Boolean(since), since ?? "", Boolean(before), before ?? "", waitMs, receivedOrder === true,
      session.principal.ownerUserId, session.principal.agentId, session.principal.agentName,
      session.run.channelId, session.run.runId, session.run.machineId, session.run.hostId,
    )) as { wire: Extract<AgentInstanceServerMessage, { type: "trace_history_requested" }>; binding: AgentHostTraceBinding };
    return new Promise((resolve) => {
      const timer = setTimeout(() => { if (this.pendingTraceRequests.has(requestId)) this.finishTraceRequest(requestId, unavailableAgentHostTrace("host_timeout")); }, this.traceRequestTimeoutMs + waitMs);
      this.pendingTraceRequests.set(requestId, { binding, request: { maxEvents: plan.boundedMaxEvents, since, before, receivedOrder, ...(waitMs ? { waitMs } : {}) }, timer, resolves: [resolve] });
      mbt.traceRegistryRegisterPending(this.traceRegistry, requestId, plan.coalesceKey, this.socketIdOf(targetSocket), instanceId, session.run.machineId, waitMs > 0);
      try { this.sockets.send(targetSocket, wire); } catch { this.finishTraceRequest(requestId, unavailableAgentHostTrace("host_offline")); }
    });
  }

  terminateTraceSession(instanceId: string, reason = "Stopped from xMatrix web"): boolean {
    mbt.traceRegistryRememberTerminal(this.traceRegistry, instanceId);
    this.signedOutInstances.delete(instanceId);
    let found = false;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.instanceId !== instanceId) continue;
      found = true;
      this.finishTraceRequestsForSocket(socket, { availability: "expired", complete: false, events: [], reason: "host_expired" });
      try { this.sockets.send(socket, { type: "shutdown_requested", reason }); } finally { this.sockets.remove(socket); socket.close(1000, reason); }
      this.keepAlive?.(Promise.resolve(this.backend.disconnected?.(session, { code: 1000, reason, wasClean: true }))
        .then(() => { if (!agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) return this.onPresenceChange?.({ reason: "disconnect", session }); })
        .catch(() => undefined));
    }
    return found;
  }

  private async connect(ws: WebSocket, message: AgentInstanceConnectMessage): Promise<void> {
    const compatibility = agentInstanceCompatibility(message.runtime.clientVersion, message.runtime.protocolVersion);
    if (!compatibility.compatible) {
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: compatibility.error || "Client upgrade required" });
      this.sockets.remove(ws);
      ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
      return;
    }
    let failureStage: RuntimeFailureStage = "relay.authenticate";
    let setupComplete = false;
    let connected = false;
    try {
      await this.sockets.answerOperation(ws, message.requestId, "Agent session request could not be completed", async () => {
        const admit = admissionGate(this.admit);
        let authentication: AgentInstanceAuthorityAuthentication;
        try {
          authentication = await this.backend.authenticate(message, admit);
          admit(authentication.principal.ownerUserId);
        } catch (error) {
          if (!(error instanceof RuntimeSocketRefused)) throw error;
          setupComplete = true;
          refuseConnect(this.sockets, ws, message.requestId, error.admission, "Agent session request could not be completed");
          return;
        }
        failureStage = "relay.validate_binding";
        assertRunBinding(message, authentication);
        if (this.hasNewerConnection(authentication.run)) throw new RuntimeClientOperationError("agent_connection_superseded");
        mbt.traceRegistryForgetTerminal(this.traceRegistry, authentication.run.instanceId);
        this.signedOutInstances.delete(authentication.run.instanceId);
        failureStage = "relay.replace_connection";
        for (const [oldSocket, oldSession] of this.sockets.entries()) {
          if (oldSocket === ws || oldSession.run.instanceId !== authentication.run.instanceId) continue;
          this.failTraceRequestsForSocket(oldSocket);
          this.sockets.remove(oldSocket);
          oldSocket.close(1000, "Replaced by authenticated reconnect");
        }
        const now = new Date().toISOString();
        const clientPlatform = normalizeClientPlatform(message.runtime.platform);
        const clientReleaseChannel = inferClientReleaseChannel(message.runtime.clientVersion, message.runtime.releaseChannel);
        failureStage = "relay.send_confirmation";
        this.sockets.establish(ws, {
          principal: authentication.principal, run: authentication.run, connectedAt: now, lastSeenAt: now,
          clientVersion: message.runtime.clientVersion,
          ...(clientPlatform ? { clientPlatform } : {}),
          ...(clientReleaseChannel ? { clientReleaseChannel } : {}),
          clientProtocolVersion: message.runtime.protocolVersion, clientCapabilities: message.runtime.capabilities,
          ...(authentication.presentation ? { presentation: authentication.presentation } : {}),
        }, authentication.connected);
        this.dirtyAttachments.add(ws);
        failureStage = "relay.bind_delivery";
        await this.bindLiveDelivery(ws, this.sockets.get(ws)!);
        failureStage = "relay.publish_presence";
        await this.onPresenceChange?.({ reason: "connect", session: this.sockets.get(ws)! });
        const joined = this.sockets.get(ws);
        if (joined && this.liveOutput) this.tellLiveOutputWanted(ws, joined, this.liveOutput.wantedForMs(joined.run.channelId));
        connected = true;
        setupComplete = true;
      }, () => failureStage);
    } finally {
      if (!setupComplete) ws.close(1011, "Agent connection setup failed");
    }
    if (connected && message.joinChannel !== undefined && this.sockets.has(ws)) {
      const parsed = parseInlineJoinChannel(message.joinChannel);
      if (!parsed.valid) {
        this.sockets.sendOutput(ws, { type: "error", requestId: parsed.fallbackRequestId || message.requestId, message: "Invalid joinChannel payload on agent_instance_connect" });
        return;
      }
      await this.dispatch(ws, parsed.join);
    }
  }

  private async refresh(ws: WebSocket, message: Message<"refresh_auth">): Promise<void> {
    await this.sockets.authenticatedOperation(ws, message.requestId, this.authenticationSubject, "Agent session request could not be completed", async (session) => {
      let principal: AgentInstanceRunPrincipal;
      try { principal = await this.backend.refresh(message.token, session); } catch (error) {
        if (!(error instanceof AgentInstanceReconnectRequiredError)) throw error;
        if (this.sockets.has(ws)) this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: error.message });
        ws.close(1012, "Refresh Agent Instance connection claim");
        return;
      }
      assertSamePrincipal(session.principal, principal);
      this.sockets.authenticationRefreshed(ws, session, (ts) => ({ type: "auth_refreshed", requestId: message.requestId, ts }));
      this.dirtyAttachments.add(ws);
    });
  }

  private hasNewerConnection(run: Readonly<AgentInstanceAuthorityRunBinding>): boolean {
    return mbt.hasNewerConnection(
      Array.from(this.sockets.entries(), ([, live]) => ({ instanceId: live.run.instanceId, hasConnectionVersion: live.run.connectionVersion !== undefined, connectionVersion: live.run.connectionVersion ?? 0 })),
      run.instanceId, run.connectionVersion !== undefined, run.connectionVersion ?? 0,
    );
  }

  private async dispatch(ws: WebSocket, message: AgentInstanceAuthorityMessage): Promise<void> {
    const requestId = "requestId" in message ? message.requestId : undefined;
    await this.sockets.authenticatedOperation(ws, requestId, this.authenticationSubject, "Agent session request could not be completed", async (session) => {
      const nextPresentation = message.type === "presence_update" ? mergeAgentInstancePresentation(session.presentation, message) : undefined;
      if (message.type === "presence_update") session.run.presenceSequence = (session.run.presenceSequence ?? 0) + 1;
      const rawOutput = await this.backend.execute(session, message);
      const output = (message.type === "join_channel" || message.type === "replay_channel_history") ? this.deduplicateCatchupEditWakes(ws, rawOutput) : rawOutput;
      this.sockets.sendOutput(ws, output);
      if (message.type === "presence_update") {
        const previousStatus = session.run.instanceStatus;
        if (nextPresentation) session.presentation = nextPresentation;
        else delete session.presentation;
        for (const waiter of this.reportWaiters) waiter(session);
        if (isLiveAgentStatus(message.status)) session.run.instanceStatus = message.status;
        session.lastSeenAt = new Date().toISOString();
        this.dirtyAttachments.add(ws);
        await this.onPresenceChange?.({ reason: "update", session, status: message.status, previousStatus, ...(session.presentation?.activity ? { activity: session.presentation.activity } : {}) });
      }
      if (message.type === "agent_lifecycle" && this.isSignedOutTurnFailure(message)) {
        this.signedOutInstances.add(session.run.instanceId);
      } else if (message.type === "channel_message" || message.type === "block_stream_close") {
        this.signedOutInstances.delete(session.run.instanceId);
      }
      if (message.type === "join_channel" || message.type === "leave_channel") this.dirtyAttachments.add(ws);
      if (message.type === "client_network_sample") await this.onClientNetworkSample?.({ session, message });
      if (message.type === "unregister") {
        this.signedOutInstances.delete(session.run.instanceId);
        mbt.traceRegistryRememberTerminal(this.traceRegistry, session.run.instanceId);
        this.finishTraceRequestsForSocket(ws, { availability: "expired", complete: false, events: [], reason: "host_expired" });
        this.sockets.remove(ws);
        await this.onPresenceChange?.({ reason: "disconnect", session });
      }
    });
  }

  private isSignedOutTurnFailure(message: Message<"agent_lifecycle">): boolean {
    return isAgentTurnFailureLifecycle(message) && (
      message.reason === AGENT_SIGNED_OUT_LIFECYCLE_REASON ||
      (message.reason === AGENT_TURN_FAILURE_LIFECYCLE_REASON && isHarnessCredentialRefusalError(message.detail))
    );
  }

  private acceptEditWakeDelivery(ws: WebSocket, message: ChannelMessage, wakeEntityVersion?: number): boolean {
    const validWake = typeof wakeEntityVersion === "number" && Number.isSafeInteger(wakeEntityVersion) && wakeEntityVersion >= 1;
    const validMsg = typeof message.entityVersion === "number" && Number.isSafeInteger(message.entityVersion) && message.entityVersion >= 1;
    return mbt.editWakeTrackerAccept(
      this.editWakeTrackerOf(ws), Boolean(message.editedAt),
      validWake, validWake ? wakeEntityVersion : 0, validMsg, validMsg ? message.entityVersion! : 0,
      message.channelId, message.messageId,
    );
  }

  private deduplicateCatchupEditWakes(
    ws: WebSocket,
    output: AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined,
  ): AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined {
    if (!output) return output;
    const { json, shielded } = shieldJson(output);
    const deduped = mbt.deduplicateCatchupOutputJson(this.editWakeTrackerOf(ws), json);
    return deduped ? (unshieldValue(JSON.parse(deduped), shielded) as AgentInstanceServerMessage | readonly AgentInstanceServerMessage[]) : undefined;
  }

  private completeTraceHistory(ws: WebSocket, message: Message<"trace_history_result">): void {
    const session = this.sockets.get(ws);
    if (!mbt.traceRegistryValidateCompletion(this.traceRegistry, message.requestId, this.socketIdOf(ws), message.instanceId, session !== undefined, session?.run.machineId ?? "")) return;
    const pending = this.pendingTraceRequests.get(message.requestId);
    if (!pending) return;
    this.finishTraceRequest(message.requestId, sanitizeAgentHostTraceHistory(message, pending.binding, pending.request) ?? unavailableAgentHostTrace("invalid_host_response"));
  }

  private failTraceRequestsForSocket(ws: WebSocket): void { this.finishTraceRequestsForSocket(ws, unavailableAgentHostTrace("host_offline")); }
  private finishTraceRequestsForSocket(ws: WebSocket, result: AgentHostTraceReadResult): void {
    for (const reqId of mbt.traceRegistryFindRequestsForSocket(this.traceRegistry, this.socketIdOf(ws))) this.finishTraceRequest(reqId, result);
  }
  private retireOldestTraceWait(instanceId: string): boolean {
    const reqId = mbt.traceRegistryFindOldestWait(this.traceRegistry, instanceId);
    if (!reqId) return false;
    this.finishTraceRequest(reqId, unavailableAgentHostTrace("host_timeout"));
    return true;
  }
  private finishTraceRequest(requestId: string, result: AgentHostTraceReadResult): void {
    const pending = this.pendingTraceRequests.get(requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingTraceRequests.delete(requestId);
    mbt.traceRegistryFinishPending(this.traceRegistry, requestId);
    this.traceRequestBudget.finish(requestId);
    for (const resolve of pending.resolves) resolve(result);
  }
  private async bindLiveDelivery(ws: WebSocket, session: AgentInstanceRuntimeSession): Promise<void> {
    await this.backend.connected?.(session, async (message) => {
      if (this.sockets.get(ws) !== session) throw new RuntimeClientOperationError("agent_delivery_binding_stale");
      this.sockets.send(ws, message);
    });
  }
}

export type AgentInstancePresenceChangeHandler = (input: {
  reason: "connect" | "update" | "disconnect"; session: Readonly<AgentInstanceRuntimeSession>;
  status?: AgentStatus; previousStatus?: LiveAgentStatus; activity?: string;
}) => void | Promise<void>;

export type AgentInstanceClientNetworkSampleHandler = (input: {
  session: Readonly<AgentInstanceRuntimeSession>; message: Message<"client_network_sample">;
}) => void | Promise<void>;

export function agentInstanceHasLiveReplacement(sessions: Iterable<Readonly<AgentInstanceRuntimeSession>>, instanceId: string): boolean {
  return mbt.agentInstanceHasLiveReplacement(Array.from(sessions, (s) => s.run.instanceId), instanceId);
}

export { agentInstanceCompatibility };

type BindingSource = "connect_message" | "authority_snapshot" | "authority_binding" | "refresh_principal";
type BindingField = "spaceId" | "status" | "channelId" | "executionKey" | "agentId" | "runId" | "ownerUserId" | "machineId" | "instanceId" | "agentName" | "token" | "instanceStatus";

function assertRunBinding(message: AgentInstanceConnectMessage, authentication: AgentInstanceAuthorityAuthentication): void {
  const result = mbt.validateRunBindingJson(shieldJson(message).json, shieldJson(authentication).json);
  if (!result.ok) throw new RuntimeClientOperationError("agent_run_binding_mismatch", { source: result.source as BindingSource, field: result.field as BindingField });
}

function assertSamePrincipal(expected: AgentInstanceRunPrincipal, actual: AgentInstanceRunPrincipal): void {
  const result = mbt.validateSamePrincipal(expected, actual);
  if (!result.ok) throw new RuntimeClientOperationError("agent_run_binding_mismatch", { source: result.source as BindingSource, field: result.field as BindingField });
}

export type AgentChannelLiveDeliveryInput = {
  deliveryKind?: "update"; editedAt?: string; editedBy?: Record<string, unknown>; movedAt?: string; movedBy?: Record<string, unknown>;
  recalledAt?: string; deletedAt?: string; channelId: string; messageId: string; sequence: number;
  position?: string; parentMessageId?: string; afterMessageId?: string; entityVersion?: number; bodyHash?: string;
  body: string; previousBody?: string; from: Record<string, unknown>; sentAt: string;
  replyToMessageId?: string; replyTo?: Record<string, unknown>; metadata?: Record<string, unknown>;
  attachments?: unknown[]; appMentions?: unknown[]; wakeSubscriberInstanceIds?: readonly string[];
  attentionTargetInstanceIds?: readonly string[]; wakeAllLiveAgents?: boolean; wakeOnlyTargetedSubscribers?: boolean;
  reportLiveDeliveryInventory?: boolean; openQuestionsByInstance?: Record<string, readonly { requestRef: string; text: string }[]>;
};

export type AgentInterruptedInstance = { instanceId: string; agentName: string; channelInstanceId?: string };
export type AgentConnectedLiveInstance = { instanceId: string; status: string; channelInstanceId?: string; lastSeenAt?: string; connectedAt?: string };
type AgentAttentionDeliveryEvent = { instanceId: string; actorName?: string; blockId: string; charOffset?: number; charEnd?: number; source: "work_delivery" };
export type AgentChannelLiveDeliveryResult = {
  matched: number; delivered: number; interrupted: number;
  interruptedInstances?: AgentInterruptedInstance[]; wokenInstanceIds?: string[];
  workDeliveredInstanceIds?: string[]; connectedInstances?: AgentConnectedLiveInstance[];
};

function sessionFanoutMeta(session: AgentInstanceRuntimeSession, index: number, message?: ChannelMessage) {
  const recipient = { agentName: session.principal.agentName, instanceId: session.run.instanceId, agentId: session.principal.agentId, channelInstanceId: session.run.channelInstanceId };
  return {
    index, channelId: session.run.channelId, instanceId: session.run.instanceId, agentId: session.principal.agentId,
    agentName: session.principal.agentName, channelInstanceId: session.run.channelInstanceId ?? "",
    instanceStatus: session.run.instanceStatus, runtimeStatus: session.presentation?.runtimeState?.status ?? "",
    lastSeenAt: session.lastSeenAt ?? "", connectedAt: session.connectedAt ?? "",
    defaultDeliveryIntent: message ? agentChannelMessageDeliveryIntent(message, recipient) : "work",
    defaultRequestsInterrupt: message ? agentChannelMessageRequestsInterrupt(message, recipient) : false,
    defaultMaySteer: message ? agentChannelMessageMaySteer(message, recipient) : false,
    addressesRecipient: message ? messageAddressesRecipient(message.body, recipient) : false,
  };
}

function fromFields(from: Record<string, unknown>) {
  return {
    fromKind: typeof from.kind === "string" ? from.kind : "", fromInstanceId: typeof from.instanceId === "string" ? from.instanceId : "",
    fromAgentId: typeof from.agentId === "string" ? from.agentId : "", fromIdentityId: typeof from.identityId === "string" ? from.identityId : "",
  };
}

function editedByFields(editedBy: Record<string, unknown> | undefined) {
  return {
    editedByKind: typeof editedBy?.kind === "string" ? editedBy.kind : "", editedByInstanceId: typeof editedBy?.instanceId === "string" ? editedBy.instanceId : "",
    editedByAgentId: typeof editedBy?.agentId === "string" ? editedBy.agentId : "", editedByIdentityId: typeof editedBy?.identityId === "string" ? editedBy.identityId : "",
  };
}

function messageSenderFromDelivery(value: unknown): MessageSender | undefined {
  const record = plainDeliveryRecord(value);
  if (!record) return undefined;
  const { json, shielded } = shieldJson(record);
  const normalized = mbt.normalizeMessageSenderJson(json);
  return normalized !== undefined ? (unshieldValue(JSON.parse(normalized), shielded) as MessageSender) : undefined;
}

function parseInlineJoinChannel(value: unknown): { valid: true; join: Message<"join_channel"> } | { valid: false; fallbackRequestId: string } {
  const record = plainDeliveryRecord(value);
  if (!record) return { valid: false, fallbackRequestId: "" };
  const cursor = plainDeliveryRecord(record.editCatchupCursor);
  const cursorMs = cursor && typeof cursor.editedAt === "string" ? Date.parse(cursor.editedAt) : Number.NaN;
  const cursorValid = Number.isFinite(cursorMs);
  const { json, shielded } = shieldJson(record);
  const parsed = mbt.parseInlineJoinChannelJson({
    rawJson: json,
    editedAfterDateValid: typeof record.editedAfter === "string" && Number.isFinite(Date.parse(record.editedAfter)),
    cursorEditedAtDateValid: cursorValid,
    cursorEditedAtIso: cursorValid ? new Date(cursorMs).toISOString() : "",
  });
  return parsed.valid
    ? { valid: true, join: unshieldValue(JSON.parse(parsed.joinJson), shielded) as Message<"join_channel"> }
    : { valid: false, fallbackRequestId: parsed.fallbackRequestId };
}
