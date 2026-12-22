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
  CLIENT_UPGRADE_REQUIRED_CLOSE_CODE,
  computeEditCursorSpan,
  crossChannelReplyRelay,
  inferClientReleaseChannel,
  isLiveAgentStatus,
  isQuietMessage,
  isSpaceLiveSourceMetadata,
  normalizeClientPlatform,
  routingModelEffortOptions,
  routingModelOptionNamed,
  routingModelOptions,
  sanitizeAgentInstancePresentation,
  type AgentStatus,
  type ChannelMessage,
  type ClientPlatform,
  type ClientReleaseChannel,
  type LiveAgentStatus,
  type MessageSender,
} from "@xmatrix/protocol";
import {
  AgentInstanceConnectionController,
  type AgentInstanceConnectionPort,
} from "../connections/agent-instance/controller";
import { RuntimeClientOperationError, runtimeOperationFailure, type RuntimeFailureStage } from "./runtime-operation-failure";
import {
  daemonClientCompatibility as agentInstanceCompatibility,
  refuseConnect,
  RuntimeSocketRefused,
  type RuntimeSocketAdmit,
} from "./runtime-socket-admission";
import { RuntimeSocketState, type OrderedSocketConcurrencyGate, type RuntimeSocketCloseArgs } from "./ordered-socket-dispatch";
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
  agentChannelMessageMaySteer,
  agentChannelMessageRequestsInterrupt,
  channelMessage,
  messageAddressesRecipient,
} from "./channel-message-frame";
import { isChannelMessageUpdate } from "./channel-update-delivery";
import { mergeAgentInstancePresentation, type AgentInstancePresentation } from "./agent-instance-presentation";
import {
  agentActorLabel,
  agentMentionTarget,
  authenticateWithAdmission,
  boundedMapSet,
  boundedSetAdd,
  closedOnRehydrateGuard,
  createErrorFrame,
  isNonNegativeSafeInt,
  isPositiveSafeInt,
  isValidIsoDate,
  omitUndefined,
  orderedConnectionPort,
  parseEditCatchupCursor,
  rejectIncompatibleConnect,
  trimNonEmpty,
} from "./relay-socket-port-shared";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<AgentInstanceClientMessage, { type: Type }>;

export const AGENT_INSTANCE_CONTROL_SWITCH_TIMEOUT_MS = 30_000;
export const AGENT_INSTANCE_TURN_INTERRUPT_TIMEOUT_MS = 15_000;
export const AGENT_INSTANCE_STARTING_SWITCH_WAIT_MS = 15_000;
export const REPROJECT_MACHINE_CONCURRENCY = 2;

const AGENT_SESSION_FALLBACK_COPY = "Agent session request could not be completed";

/** FIFO concurrency gate shared across sockets for machine-reachability reprojection. */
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
    if (this.active < this.limit) {
      this.active += 1;
      return Promise.resolve(grant());
    }
    return new Promise((resolve) => this.waiters.push(() => resolve(grant())));
  }
}

export interface AgentInstanceRunPrincipal {
  ownerUserId: string;
  agentId: string;
  agentName: string;
  spaceId: string;
  runId: string;
  executionKey: string;
  channelId: string;
  machineId: string;
  hostId: string;
}

export interface AgentInstanceAuthorityRunBinding {
  runId: string;
  agentId: string;
  instanceId: string;
  executionKey: string;
  channelId: string;
  machineId: string;
  hostId: string;
  status: "starting" | "running";
  instanceStatus: LiveAgentStatus;
  connectionVersion?: number;
  presenceSequence?: number;
  channelInstanceId?: string;
  cwd?: string;
  repository?: string;
  initialJoinSince?: string;
  initialJoinWatermark?: {
    snapshotAt: string;
    contentRevision?: number;
    snapshotFromSequence?: number;
    editedVersions?: Record<string, number>;
  };
}

export interface AgentInstanceAuthorityAuthentication {
  principal: AgentInstanceRunPrincipal;
  run: AgentInstanceAuthorityRunBinding;
  presentation?: AgentInstancePresentation;
  connected: Extract<AgentInstanceServerMessage, { type: "agent_instance_connected" }>;
}

export interface AgentInstanceRuntimeSession {
  principal: AgentInstanceRunPrincipal;
  run: AgentInstanceAuthorityRunBinding;
  connectedAt: string;
  lastSeenAt: string;
  clientVersion?: string;
  clientPlatform?: ClientPlatform;
  clientReleaseChannel?: ClientReleaseChannel;
  clientProtocolVersion?: number;
  clientCapabilities?: string[];
  presentation?: AgentInstancePresentation;
}

export interface AgentInstanceControlSwitchBinding {
  kind: "model" | "effort" | "interrupt";
  ownerUserId: string;
  agentId: string;
  runId: string;
  instanceId: string;
  requestId: string;
}

export interface AgentInstanceControlSwitchResult {
  value?: string;
  error?: string;
  interruptedTurn?: boolean;
  queued?: boolean;
  interruptOutcome?: AgentTurnInterruptOutcome;
  executionId?: string;
}

export interface AgentInstanceTurnInterruptOutcome {
  status: AgentTurnInterruptOutcome | "no_instance";
  instanceId?: string;
  mentionTarget?: string;
  executionId?: string;
  message?: string;
}

export type AgentInstanceControlSwitchOutcome = import("../product-agent-model-effort").ProductAgentControlOutcome;

type AgentInstanceAuthorityMessage = Exclude<
  AgentInstanceClientMessage,
  AgentInstanceConnectMessage | Message<"ping"> | Message<"refresh_auth"> | Message<"live_output">
>;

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
  execute(
    session: Readonly<AgentInstanceRuntimeSession>,
    message: AgentInstanceAuthorityMessage,
  ): Promise<AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined>;
  connected?(
    session: Readonly<AgentInstanceRuntimeSession>,
    deliver: (message: AgentInstanceServerMessage) => Promise<void>,
  ): void | Promise<void>;
  disconnected?(
    session: Readonly<AgentInstanceRuntimeSession>,
    details: { code?: number; reason?: string; wasClean?: boolean },
  ): void | Promise<void>;
  observeMachineReachability?(reachable: (session: Readonly<AgentInstanceRuntimeSession>) => boolean): void;
  observeBlockStatePublisher?(
    publish: (frame: import("@xmatrix/protocol").HumanChannelBlockStateMessage) => void,
    forget: (channelId: string, blockId: string) => void,
  ): void;
  reproject?(session: Readonly<AgentInstanceRuntimeSession>): Promise<void>;
}

export class AgentInstanceReconnectRequiredError extends Error {}

/** Pure Authority composition for `/ws/agent-instances`. */
export class AgentInstanceRuntimeTransport {
  readonly controller: AgentInstanceConnectionController;
  private readonly sockets: RuntimeSocketState<AgentInstanceRuntimeSession, AgentInstanceServerMessage>;
  private readonly reportWaiters = new Set<(session: Readonly<AgentInstanceRuntimeSession>) => void>();
  private readonly backend: AgentInstanceSocketBackend;
  private readonly pendingTraceRequests = new Map<string, {
    key: string;
    socket: WebSocket;
    binding: AgentHostTraceBinding;
    request: AgentHostTraceReadRequest;
    timer: ReturnType<typeof setTimeout>;
    resolves: Array<(result: AgentHostTraceReadResult) => void>;
  }>();
  private readonly pendingTraceRequestIdsByKey = new Map<string, string>();
  private readonly traceRequestBudget = new AgentHostTraceRequestBudget();
  private readonly terminalTraceInstances = new Set<string>();
  private readonly dirtyAttachments = new WeakSet<WebSocket>();
  private readonly reprojectGate = new ConcurrencyGate(REPROJECT_MACHINE_CONCURRENCY);
  private readonly pendingReproject = new WeakSet<WebSocket>();
  private readonly deliveredEditWakeVersions = new WeakMap<WebSocket, Map<string, number>>();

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
      createErrorFrame,
      async (session, details) => {
        if (agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) return;
        console.info("Agent transport disconnected", {
          instanceId: session.run.instanceId,
          runId: session.run.runId,
          code: details.code,
          wasClean: details.wasClean,
          connectionVersion: session.run.connectionVersion,
        });
        await this.backend.disconnected?.(session, details);
        if (agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) return;
        await this.onPresenceChange?.({ reason: "disconnect", session });
      },
    );
    const port: AgentInstanceConnectionPort = {
      ...orderedConnectionPort(this.sockets, this.connect.bind(this), this.refresh.bind(this)),
      dispatch: (ws, message) => {
        if (message.type === "event_publish" && message.eventType === "llm_trace") return;
        this.sockets.ordered.schedule(this.dispatch(ws, message));
      },
      liveOutput: (ws, message) => {
        const session = this.sockets.get(ws);
        if (session) this.liveOutput?.frame(session, message);
      },
      traceHistoryResult: (ws, message) => this.sockets.ordered.schedule(
        Promise.resolve().then(() => this.completeTraceHistory(ws, message)),
      ),
    };
    this.controller = new AgentInstanceConnectionController(port);
  }

  session(ws: WebSocket): Readonly<AgentInstanceRuntimeSession> | undefined { return this.sockets.get(ws); }
  consumeAttachmentDirty(ws: WebSocket): boolean { return this.dirtyAttachments.delete(ws); }

  hibernationAttachment(ws: WebSocket): AgentInstanceHibernationAttachment | undefined {
    const session = this.sockets.get(ws);
    return session ? serializeAgentInstanceHibernationAttachment(session) : undefined;
  }

  private scheduleDisconnectCleanup(
    session: Readonly<AgentInstanceRuntimeSession>,
    details: { code?: number; reason?: string; wasClean?: boolean },
    checkBeforeBackend: boolean,
  ): void {
    const cleanup = (async () => {
      if (checkBeforeBackend && agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) return;
      await this.backend.disconnected?.(session, details);
      if (!agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) {
        await this.onPresenceChange?.({ reason: "disconnect", session });
      }
    })().catch(() => undefined);
    this.keepAlive?.(cleanup);
  }

  private replaceSockets(
    keep: WebSocket,
    predicate: (session: Readonly<AgentInstanceRuntimeSession>) => boolean,
    reason: string,
  ): void {
    for (const [oldSocket, oldSession] of this.sockets.entries()) {
      if (oldSocket === keep || !predicate(oldSession)) continue;
      this.failTraceRequestsForSocket(oldSocket);
      this.sockets.remove(oldSocket);
      oldSocket.close(1000, reason);
    }
  }

  private expireInstanceTraceRequests(ws: WebSocket, instanceId: string): void {
    boundedSetAdd(this.terminalTraceInstances, instanceId, 256);
    this.finishTraceRequestsForSocket(ws, EXPIRED_TRACE_RESULT);
  }

  rehydrate(ws: WebSocket, value: unknown): boolean {
    const attachment = parseAgentInstanceHibernationAttachment(value);
    if (!attachment) return false;
    const compatible = agentInstanceCompatibility(
      attachment.session.clientVersion,
      attachment.session.clientProtocolVersion,
    ).compatible;
    if (closedOnRehydrateGuard(ws, compatible, this.admit, attachment.session.principal.ownerUserId, () => {
      this.scheduleDisconnectCleanup(
        attachment.session,
        { code: CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, reason: "Client upgrade required", wasClean: false },
        true,
      );
    })) {
      return true;
    }
    if (this.hasNewerConnection(attachment.session.run)) {
      ws.close(1000, "Replaced by newer authenticated connection");
      return true;
    }
    this.replaceSockets(ws, (old) => sameTraceHostSession(old, attachment.session), "Replaced by exact host hibernation restore");
    this.sockets.restore(ws, attachment.session);
    void this.bindLiveDelivery(ws, attachment.session);
    return true;
  }

  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }

  handleClose(...args: RuntimeSocketCloseArgs): Promise<void> {
    this.failTraceRequestsForSocket(args[0]);
    return this.sockets.closeWithController(this.controller.socket, ...args);
  }

  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    const { type, dispatch } = this.controller.prepareFrame(ws, frame);
    const lane = type === "block_stream_open" || type === "block_stream_delta" || type === "live_output"
      ? "preview"
      : type === "channel_activity" || type === "presence_update"
        ? "report"
        : "ordered";
    return this.sockets.ordered.run(ws, type ?? "frame", dispatch, true, lane);
  }

  liveSessions(): readonly Readonly<AgentInstanceRuntimeSession>[] {
    return Array.from(this.sockets.entries(), ([, session]) => session);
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
      const recipients = new Set<string>();
      for (const [, session] of this.sockets.entries()) {
        if (session.run.channelId !== input.channelId) continue;
        const targeted = input.wakeSubscriberInstanceIds?.includes(session.run.instanceId) === true;
        if (input.wakeOnlyTargetedSubscribers && !targeted) continue;
        if (input.deliveryKind === "update"
          ? shouldWakeOnUpdate(input, session, targeted)
          : (!input.wakeSubscriberInstanceIds || targeted) && !deliveryWasAuthoredBy(input.from, session)) {
          recipients.add(session.principal.agentId);
        }
      }
      return Promise.all([...recipients].map(async (agentId) => {
        const windows = await loadDocumentWindows(read, input.channelId, agentId, [input.messageId]);
        return [agentId, windows.get(input.messageId)] as const;
      })).then((entries) => this.fanOutChannelMessage(input, options, new Map(entries)));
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
    const requester = relay?.requesterInstanceId;
    const requesterIsLive = !!requester && Array.from(this.sockets.entries()).some(([, session]) =>
      session.run.channelId === channelId && session.run.instanceId === requester);
    let matched = 0;
    let delivered = 0;
    let interrupted = 0;
    const interruptedInstances: AgentInterruptedInstance[] = [];
    const wokenInstanceIds: string[] = [];
    const workDeliveredInstanceIds: string[] = [];
    const connectedInstances: AgentConnectedLiveInstance[] = [];
    const seenConnectedInstanceIds = new Set<string>();
    const wakeSubscribers = input.wakeSubscriberInstanceIds !== undefined ? new Set(input.wakeSubscriberInstanceIds) : null;
    const attentionTargets = input.attentionTargetInstanceIds !== undefined ? new Set(input.attentionTargetInstanceIds) : null;

    const recordConnected = (session: Readonly<AgentInstanceRuntimeSession>) => {
      if (seenConnectedInstanceIds.has(session.run.instanceId)) return;
      seenConnectedInstanceIds.add(session.run.instanceId);
      connectedInstances.push(omitUndefined({
        instanceId: session.run.instanceId,
        status: isSessionBusy(session) ? "busy" : session.run.instanceStatus,
        channelInstanceId: session.run.channelInstanceId || undefined,
        lastSeenAt: session.lastSeenAt || undefined,
        connectedAt: session.connectedAt || undefined,
      }));
    };

    const emitAttention = (
      session: Readonly<AgentInstanceRuntimeSession>,
      editSpan?: { charOffset: number; charEnd: number },
    ) => {
      options?.onAttentionDelivery?.(omitUndefined({
        instanceId: session.run.instanceId,
        actorName: agentActorLabel(session.principal.agentName, session.run.channelInstanceId),
        blockId: message.messageId,
        charOffset: editSpan?.charOffset,
        charEnd: editSpan?.charEnd,
        source: "work_delivery" as const,
      }));
    };

    const recordInterrupt = (
      session: Readonly<AgentInstanceRuntimeSession>,
      interruptRequested: boolean,
      steerAllowed: boolean,
    ) => {
      if (!interruptRequested) return;
      interrupted += 1;
      if (!steerAllowed && isSessionBusy(session)) {
        interruptedInstances.push(omitUndefined({
          instanceId: session.run.instanceId,
          agentName: session.principal.agentName,
          channelInstanceId: session.run.channelInstanceId || undefined,
        }));
      }
    };

    const buildTurnFrame = (
      session: Readonly<AgentInstanceRuntimeSession>,
      recipient: ReturnType<typeof agentDeliveryRecipient>,
      deliveryIntent: "work" | "context",
      interruptRequested: boolean,
      steerAllowed: boolean,
    ): Extract<AgentInstanceServerMessage, { type: "channel_message_received" }> => omitUndefined({
      type: "channel_message_received" as const,
      message,
      prompt: renderAgentTurnMessage(
        message,
        { ...recipient, openQuestionsForSender: input.openQuestionsByInstance?.[session.run.instanceId], document: documents?.get(recipient.agentId) },
        new Date().toISOString(),
      ),
      ackRequired: true as const,
      deliveryIntent: deliveryIntent === "context" ? ("context" as const) : undefined,
      interruptRequested: interruptRequested ? (true as const) : undefined,
      steerAllowed: steerAllowed ? (true as const) : undefined,
    });

    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.channelId !== channelId) continue;
      if (input.wakeOnlyTargetedSubscribers === true && !wakeSubscribers?.has(session.run.instanceId)) continue;
      if (input.deliveryKind !== "update" && deliveryWasAuthoredBy(input.from, session)) continue;
      if (relay?.replierInstanceId === session.run.instanceId) continue;
      const answerIsAnothers = requesterIsLive && session.run.instanceId !== requester;
      const recipient = agentDeliveryRecipient(session);
      matched += 1;

      if (input.deliveryKind === "update") {
        try {
          this.sockets.send(socket, { type: "channel_message_updated", channelId, message });
          delivered += 1;
          recordConnected(session);
          if (shouldWakeOnUpdate(input, session, wakeSubscribers?.has(session.run.instanceId) === true) &&
              this.acceptEditWakeDelivery(socket, message)) {
            const isFactFeed = message.from.kind === "app" || isQuietMessage(message.metadata) || isSpaceLiveSourceMetadata(message.metadata);
            const explicitlyAddressed = !isFactFeed && (
              attentionTargets !== null ? attentionTargets.has(session.run.instanceId) : messageAddressesRecipient(message.body, recipient)
            );
            const interruptRequested = !isFactFeed;
            const steerAllowed = interruptRequested && !explicitlyAddressed;
            this.sockets.send(socket, buildTurnFrame(session, recipient, "work", interruptRequested, steerAllowed));
            wokenInstanceIds.push(session.run.instanceId);
            workDeliveredInstanceIds.push(session.run.instanceId);
            recordInterrupt(session, interruptRequested, steerAllowed);
            if (explicitlyAddressed) {
              emitAttention(
                session,
                typeof input.previousBody === "string" && input.previousBody !== message.body
                  ? computeEditCursorSpan(input.previousBody, message.body)
                  : undefined,
              );
            }
          }
        } catch { /* Offline clients repair from authoritative history. */ }
        continue;
      }

      const targetedWork = input.wakeAllLiveAgents === true || wakeSubscribers?.has(session.run.instanceId) === true;
      const deliveryIntent = input.wakeAllLiveAgents || wakeSubscribers !== null
        ? (targetedWork ? "work" : "context")
        : answerIsAnothers ? "context" : agentChannelMessageDeliveryIntent(message, recipient);
      const interruptRequested = deliveryIntent !== "context" && !answerIsAnothers &&
        (targetedWork ? message.from.kind !== "app" && !isQuietMessage(message.metadata) : agentChannelMessageRequestsInterrupt(message, recipient));
      const addressed = attentionTargets !== null ? attentionTargets.has(session.run.instanceId) : messageAddressesRecipient(message.body, recipient);
      const steerAllowed = interruptRequested && (targetedWork ? !addressed : agentChannelMessageMaySteer(message, recipient));
      try {
        this.sockets.send(socket, buildTurnFrame(session, recipient, deliveryIntent, interruptRequested, steerAllowed));
        delivered += 1;
        recordConnected(session);
        if (deliveryIntent === "work") {
          workDeliveredInstanceIds.push(session.run.instanceId);
          if (message.from.kind !== "app" && addressed) emitAttention(session);
        }
        if (targetedWork) wokenInstanceIds.push(session.run.instanceId);
        recordInterrupt(session, interruptRequested, steerAllowed);
      } catch { /* Best-effort live fanout. */ }
    }

    const includeInventory = input.reportLiveDeliveryInventory === true;
    return omitUndefined({
      matched,
      delivered,
      interrupted,
      interruptedInstances: interruptedInstances.length ? interruptedInstances : undefined,
      wokenInstanceIds: wokenInstanceIds.length ? wokenInstanceIds : undefined,
      workDeliveredInstanceIds: includeInventory && workDeliveredInstanceIds.length ? workDeliveredInstanceIds : undefined,
      connectedInstances: includeInventory && connectedInstances.length ? connectedInstances : undefined,
    });
  }

  wantLiveOutput(channelId: string, forMs: number): number {
    let told = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.channelId === channelId && this.tellLiveOutputWanted(socket, session, forMs)) told += 1;
    }
    return told;
  }

  private tellLiveOutputWanted(ws: WebSocket, session: Readonly<AgentInstanceRuntimeSession>, forMs: number): boolean {
    if (forMs <= 0 || !session.clientCapabilities?.includes(AGENT_RUNTIME_LIVE_OUTPUT)) return false;
    try {
      this.sockets.send(ws, { type: "live_output_wanted", channelId: session.run.channelId, forMs });
      return true;
    } catch {
      return false;
    }
  }

  private findSoleTarget(
    predicate: (session: Readonly<AgentInstanceRuntimeSession>) => boolean,
  ): readonly [WebSocket, AgentInstanceRuntimeSession] | undefined {
    const targets = Array.from(this.sockets.entries()).filter(([, session]) => predicate(session));
    return targets.length === 1 ? targets[0] : undefined;
  }

  private sendToSoleTarget(
    predicate: (session: Readonly<AgentInstanceRuntimeSession>) => boolean,
    frame: AgentInstanceServerMessage,
  ): boolean {
    const target = this.findSoleTarget(predicate);
    if (!target) return false;
    this.sockets.send(target[0], frame);
    return true;
  }

  deliverTurnRetry(input: {
    runId: string;
    instanceId: string;
    ownerUserId: string;
    channelId: string;
    message: Extract<AgentInstanceServerMessage, { type: "agent_turn_retry_decision" }>;
  }): boolean {
    if (input.message.action !== "stop" || input.message.input !== undefined) return false;
    return this.sendToSoleTarget(
      (session) => session.run.runId === input.runId &&
        session.run.instanceId === input.instanceId &&
        session.principal.ownerUserId === input.ownerUserId &&
        session.run.channelId === input.channelId &&
        session.clientCapabilities?.includes("agent_turn_retry") === true,
      input.message,
    );
  }

  deliverSwitchContinuation(input: { channelId: string; instanceId: string; requestIds: string[]; prompt: string }): boolean {
    return this.sendToSoleTarget(
      (session) => session.run.instanceId === input.instanceId &&
        session.run.channelId === input.channelId &&
        session.clientCapabilities?.includes(SWITCH_CONTINUATION_FRAME_CAPABILITY) === true,
      { type: "agent_switch_continuation", ...input },
    );
  }

  deliverAgentInboxWake(input: {
    channelId: string;
    instanceId: string;
    wake: Extract<AgentInstanceServerMessage, { type: "agent_inbox_wake" }>;
  }): { delivered: boolean; unsupported: boolean } {
    let matched = 0;
    let delivered = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.channelId !== input.channelId ||
          session.run.instanceId !== input.instanceId ||
          input.wake.channelId !== input.channelId) continue;
      matched += 1;
      const frame = inboxDelivery(input.wake, session.clientCapabilities, session);
      if (!frame) continue;
      try {
        this.sockets.send(socket, frame);
        delivered += 1;
      } catch {
        // Reconnect replays from data.agent_inbox.
      }
    }
    return { delivered: delivered > 0, unsupported: matched > 0 && delivered === 0 };
  }

  private async awaitControlRpc(
    socket: WebSocket,
    session: Readonly<AgentInstanceRuntimeSession>,
    kind: AgentInstanceControlSwitchBinding["kind"],
    timeoutMs: number,
    buildFrame: (requestId: string) => AgentInstanceServerMessage,
  ): Promise<
    | { ok: true; requestId: string; result: AgentInstanceControlSwitchResult }
    | { ok: false; phase: "send" | "await"; error: unknown }
  > {
    const requestId = crypto.randomUUID();
    const binding: AgentInstanceControlSwitchBinding = {
      kind,
      ownerUserId: session.principal.ownerUserId,
      agentId: session.principal.agentId,
      runId: session.principal.runId,
      instanceId: session.run.instanceId,
      requestId,
    };
    const pending = this.backend.awaitControlResult!(binding, timeoutMs);
    try {
      this.sockets.send(socket, buildFrame(requestId));
    } catch (error) {
      void pending.catch(() => undefined);
      return { ok: false, phase: "send", error };
    }
    try {
      return { ok: true, requestId, result: await pending };
    } catch (error) {
      return { ok: false, phase: "await", error };
    }
  }

  async switchInstanceControl(input: {
    channelId: string;
    target: string;
    kind: "model" | "effort";
    value?: string;
    reportedModels?: unknown[];
    awaitStarting?: boolean;
    startingWaitMs?: number;
    includeSwitchReceipt?: boolean;
  }): Promise<AgentInstanceControlSwitchOutcome> {
    const wanted = input.target.trim().toLowerCase();
    const addressed = (session: Readonly<AgentInstanceRuntimeSession>) => session.run.channelId === input.channelId &&
      (agentMentionTarget(session.principal.agentName, session.run.channelInstanceId).toLowerCase() === wanted ||
        `${session.principal.agentId}:${session.run.channelInstanceId}`.toLowerCase() === wanted);
    let target = this.findSoleTarget(addressed);
    if (!target && input.awaitStarting && !this.liveSessions().some(addressed)) {
      await new Promise<void>((resolve) => {
        const done = () => { clearTimeout(timer); this.reportWaiters.delete(waiter); resolve(); };
        const waiter = (session: Readonly<AgentInstanceRuntimeSession>) => { if (addressed(session)) done(); };
        const timer = setTimeout(done, input.startingWaitMs ?? AGENT_INSTANCE_STARTING_SWITCH_WAIT_MS);
        this.reportWaiters.add(waiter);
      });
      target = this.findSoleTarget(addressed);
    }
    if (!target) return { status: "no_instance" };
    const [socket, live] = target;
    const session = live.presentation?.models?.length || !input.reportedModels?.length
      ? live
      : {
          ...live,
          presentation: { ...live.presentation, models: sanitizeAgentInstancePresentation({ models: input.reportedModels })?.models },
        };
    const catalog = routingModelOptions(session.presentation?.models);
    const options = input.kind === "model"
      ? catalog.map((option) => option.model)
      : routingModelEffortOptions(catalog, session.presentation?.pendingModel ?? session.presentation?.model);
    const current = input.kind === "model" ? session.presentation?.model : session.presentation?.effort;
    if (!input.value) return { status: "catalog", options, ...(current ? { current } : {}) };

    const selected = input.kind === "model"
      ? (catalog.find((option) => routingModelOptionNamed(option, input.value!))?.model ??
        (options.length ? undefined : input.value.trim()))
      : (options.find((option) => option.toLowerCase() === input.value!.toLowerCase()) ??
        (options.length ? undefined : input.value.trim()));
    if (!selected) {
      return {
        status: "error",
        message: `\`${input.value}\` is not one @${input.target} offers. It offers ${options.map((option) => `\`${option}\``).join(", ")}.`,
      };
    }
    if (!this.backend.awaitControlResult) return { status: "error", message: "This Runtime cannot apply live switches." };

    const rpc = await this.awaitControlRpc(socket, session, input.kind, AGENT_INSTANCE_CONTROL_SWITCH_TIMEOUT_MS, (requestId) =>
      input.kind === "model"
        ? { type: "agent_model_switch_requested", requestId, model: selected }
        : { type: "agent_effort_switch_requested", requestId, effort: selected });
    if (!rpc.ok) {
      return { status: "error", message: rpc.error instanceof Error ? rpc.error.message : String(rpc.error) };
    }
    const { requestId, result } = rpc;
    const continuation = result.interruptedTurn ? { continuation: { instanceId: session.run.instanceId, requestId } } : {};
    if (result.error?.trim()) return { status: "error", message: result.error.trim(), ...continuation };
    const confirmed = result.value?.trim();
    if (!confirmed) return { status: "error", message: "The instance did not confirm a selection.", ...continuation };
    if (options.length && confirmed.toLowerCase() !== selected.toLowerCase()) {
      return { status: "error", message: `the instance confirmed \`${confirmed}\` instead of \`${selected}\`.`, ...continuation };
    }
    const receipt = result.queued || input.includeSwitchReceipt
      ? { instanceId: session.run.instanceId, switchRequestId: requestId, ...(current ? { previousValue: current } : {}) }
      : {};
    return {
      status: "switched",
      selected: confirmed,
      ...receipt,
      ...(result.queued ? { nextTurn: true as const, summary: `下一轮起用 ${confirmed}` } : {}),
      ...continuation,
    };
  }

  async interruptInstanceTurn(input: {
    channelId: string;
    instanceIds: readonly string[];
    reason?: string;
    timeoutMs?: number;
  }): Promise<AgentInstanceTurnInterruptOutcome[]> {
    const allowed = new Set(input.instanceIds.map((id) => id.trim()).filter(Boolean));
    if (allowed.size === 0) return [];
    const candidates = Array.from(this.sockets.entries()).filter(([, session]) =>
      session.run.channelId === input.channelId && allowed.has(session.run.instanceId));
    if (candidates.length === 0) return [];
    return Promise.all(candidates.map(async ([socket, session]): Promise<AgentInstanceTurnInterruptOutcome> => {
      const instanceId = session.run.instanceId;
      const mentionTarget = agentMentionTarget(session.principal.agentName, session.run.channelInstanceId);
      if (!session.clientCapabilities?.includes(AGENT_RUNTIME_TURN_INTERRUPT)) {
        return {
          status: "unsupported",
          instanceId,
          mentionTarget,
          message: `@${mentionTarget} 当前 CLI 版本不支持中断本轮（可升级 CLI 或在 Collaborators 面板停止该实例）。`,
        };
      }
      if (!this.backend.awaitControlResult) {
        return { status: "error", instanceId, mentionTarget, message: "This Runtime cannot interrupt turns." };
      }
      const rpc = await this.awaitControlRpc(
        socket,
        session,
        "interrupt",
        input.timeoutMs ?? AGENT_INSTANCE_TURN_INTERRUPT_TIMEOUT_MS,
        (requestId) => omitUndefined({
          type: "agent_turn_interrupt_requested" as const,
          requestId,
          channelId: input.channelId,
          reason: input.reason || undefined,
        }),
      );
      if (!rpc.ok) {
        return {
          status: "error",
          instanceId,
          mentionTarget,
          message: rpc.phase === "send"
            ? (rpc.error instanceof Error ? rpc.error.message : String(rpc.error))
            : `@${mentionTarget} 仍在运行（15 秒内未完成中断结算，实例保持运行中，未自动停止）。`,
        };
      }
      const outcome = rpc.result.interruptOutcome ?? "error";
      if (outcome === "interrupted" || outcome === "idle") {
        this.liveOutput?.clearAgent?.(instanceId, input.channelId);
      }
      return omitUndefined({
        status: outcome,
        instanceId,
        mentionTarget,
        executionId: rpc.result.executionId || undefined,
        message: rpc.result.error?.trim() || undefined,
      });
    }));
  }

  requestTraceHistory(
    instanceId: string,
    { maxEvents, since, before, receivedOrder, waitMs: requestedWaitMs }: AgentHostTraceReadRequest,
  ): Promise<AgentHostTraceReadResult> {
    if (this.terminalTraceInstances.has(instanceId)) return Promise.resolve(EXPIRED_TRACE_RESULT);
    const target = this.findSoleTarget((session) => session.run.instanceId === instanceId);
    if (!target) return Promise.resolve(unavailableAgentHostTrace("host_offline"));
    const [socket, session] = target;
    const boundedMaxEvents = Math.max(1, Math.min(maxEvents, AGENT_HOST_TRACE_MAX_EVENTS));
    const waitMs = agentHostTraceWaitMs({ since, before, waitMs: requestedWaitMs });
    const key = JSON.stringify([instanceId, boundedMaxEvents, since ?? null, before ?? null, waitMs, receivedOrder === true]);
    const coalescedRequestId = this.pendingTraceRequestIdsByKey.get(key);
    if (coalescedRequestId) {
      const pending = this.pendingTraceRequests.get(coalescedRequestId);
      if (pending?.socket === socket) {
        if (!this.traceRequestBudget.tryJoin(coalescedRequestId)) {
          return Promise.resolve(unavailableAgentHostTrace("host_overloaded"));
        }
        return new Promise((resolve) => pending.resolves.push(resolve));
      }
      this.pendingTraceRequestIdsByKey.delete(key);
    }
    const requestId = crypto.randomUUID();
    if (!this.traceRequestBudget.tryStart(instanceId, requestId) &&
        !(this.retireOldestTraceWait(instanceId) && this.traceRequestBudget.tryStart(instanceId, requestId))) {
      return Promise.resolve(unavailableAgentHostTrace("host_overloaded"));
    }
    const binding: AgentHostTraceBinding = {
      instanceId: session.run.instanceId,
      ownerUserId: session.principal.ownerUserId,
      agentId: session.principal.agentId,
      agentName: session.principal.agentName,
      channelId: session.run.channelId,
      allowedChannelIds: [session.run.channelId],
      runId: session.run.runId,
      machineId: session.run.machineId,
      hostId: session.run.hostId,
    };
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pendingTraceRequests.has(requestId)) {
          this.finishTraceRequest(requestId, unavailableAgentHostTrace("host_timeout"));
        }
      }, this.traceRequestTimeoutMs + waitMs);
      this.pendingTraceRequests.set(requestId, {
        key,
        socket,
        binding,
        request: omitUndefined({ maxEvents: boundedMaxEvents, since, before, receivedOrder, waitMs: waitMs || undefined }),
        timer,
        resolves: [resolve],
      });
      this.pendingTraceRequestIdsByKey.set(key, requestId);
      try {
        this.sockets.send(socket, omitUndefined({
          type: "trace_history_requested" as const,
          receivedOrder: receivedOrder || undefined,
          requestId,
          instanceId,
          maxEvents: boundedMaxEvents,
          maxBytes: AGENT_HOST_TRACE_PAGE_MAX_BYTES,
          since: since || undefined,
          before: before || undefined,
          waitMs: waitMs || undefined,
        }));
      } catch {
        this.finishTraceRequest(requestId, unavailableAgentHostTrace("host_offline"));
      }
    });
  }

  terminateTraceSession(instanceId: string, reason = "Stopped from xMatrix web"): boolean {
    boundedSetAdd(this.terminalTraceInstances, instanceId, 256);
    let found = false;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.instanceId !== instanceId) continue;
      found = true;
      this.finishTraceRequestsForSocket(socket, EXPIRED_TRACE_RESULT);
      try {
        this.sockets.send(socket, { type: "shutdown_requested", reason });
      } finally {
        this.sockets.remove(socket);
        socket.close(1000, reason);
      }
      this.scheduleDisconnectCleanup(session, { code: 1000, reason, wasClean: true }, false);
    }
    return found;
  }

  private async connect(ws: WebSocket, message: AgentInstanceConnectMessage): Promise<void> {
    if (rejectIncompatibleConnect(
      this.sockets,
      ws,
      message.requestId,
      agentInstanceCompatibility(message.runtime.clientVersion, message.runtime.protocolVersion),
    )) {
      return;
    }
    let failureStage: RuntimeFailureStage = "relay.authenticate";
    let setupComplete = false;
    let connected = false;
    try {
      await this.sockets.answerOperation(ws, message.requestId, AGENT_SESSION_FALLBACK_COPY, async () => {
        let authentication: AgentInstanceAuthorityAuthentication;
        try {
          authentication = await authenticateWithAdmission(
            this.admit,
            (gate) => this.backend.authenticate(message, gate),
            (auth) => auth.principal.ownerUserId,
          );
        } catch (error) {
          if (!(error instanceof RuntimeSocketRefused)) throw error;
          setupComplete = true;
          refuseConnect(this.sockets, ws, message.requestId, error.admission, AGENT_SESSION_FALLBACK_COPY);
          return;
        }
        failureStage = "relay.validate_binding";
        assertRunBinding(message, authentication);
        if (this.hasNewerConnection(authentication.run)) {
          throw new RuntimeClientOperationError("agent_connection_superseded");
        }
        this.terminalTraceInstances.delete(authentication.run.instanceId);
        failureStage = "relay.replace_connection";
        this.replaceSockets(ws, (old) => old.run.instanceId === authentication.run.instanceId, "Replaced by authenticated reconnect");
        const now = new Date().toISOString();
        failureStage = "relay.send_confirmation";
        this.sockets.establish(ws, omitUndefined({
          principal: authentication.principal,
          run: authentication.run,
          connectedAt: now,
          lastSeenAt: now,
          clientVersion: message.runtime.clientVersion,
          clientPlatform: normalizeClientPlatform(message.runtime.platform),
          clientReleaseChannel: inferClientReleaseChannel(message.runtime.clientVersion, message.runtime.releaseChannel),
          clientProtocolVersion: message.runtime.protocolVersion,
          clientCapabilities: message.runtime.capabilities,
          presentation: authentication.presentation,
        }), authentication.connected);
        this.dirtyAttachments.add(ws);
        failureStage = "relay.bind_delivery";
        await this.bindLiveDelivery(ws, this.sockets.get(ws)!);
        failureStage = "relay.publish_presence";
        await this.onPresenceChange?.({ reason: "connect", session: this.sockets.get(ws)! });
        const joined = this.sockets.get(ws);
        if (joined && this.liveOutput) {
          this.tellLiveOutputWanted(ws, joined, this.liveOutput.wantedForMs(joined.run.channelId));
        }
        connected = true;
        setupComplete = true;
      }, () => failureStage);
    } finally {
      if (!setupComplete) ws.close(1011, "Agent connection setup failed");
    }
    if (connected && message.joinChannel !== undefined && this.sockets.has(ws)) {
      const inlineJoin = parseInlineJoinChannel(message.joinChannel);
      if (!inlineJoin) {
        const rawRequestId = plainDeliveryRecord(message.joinChannel)?.requestId;
        this.sockets.sendOutput(ws, {
          type: "error",
          requestId: typeof rawRequestId === "string" ? rawRequestId : message.requestId,
          message: "Invalid joinChannel payload on agent_instance_connect",
        });
        return;
      }
      await this.dispatch(ws, inlineJoin);
    }
  }

  private async refresh(ws: WebSocket, message: Message<"refresh_auth">): Promise<void> {
    await this.sockets.authenticatedOperation(ws, message.requestId, "Agent Instance", AGENT_SESSION_FALLBACK_COPY, async (session) => {
      let principal: AgentInstanceRunPrincipal;
      try {
        principal = await this.backend.refresh(message.token, session);
      } catch (error) {
        if (!(error instanceof AgentInstanceReconnectRequiredError)) throw error;
        if (this.sockets.has(ws)) {
          this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: error.message });
        }
        ws.close(1012, "Refresh Agent Instance connection claim");
        return;
      }
      assertSamePrincipal(session.principal, principal);
      this.sockets.authenticationRefreshed(ws, session, (ts) => ({ type: "auth_refreshed", requestId: message.requestId, ts }));
      this.dirtyAttachments.add(ws);
    });
  }

  private hasNewerConnection(run: Readonly<AgentInstanceAuthorityRunBinding>): boolean {
    for (const [, live] of this.sockets.entries()) {
      if (live.run.instanceId === run.instanceId && live.run.connectionVersion !== undefined &&
          (run.connectionVersion === undefined || live.run.connectionVersion > run.connectionVersion)) return true;
    }
    return false;
  }

  private async dispatch(ws: WebSocket, message: AgentInstanceAuthorityMessage): Promise<void> {
    const requestId = "requestId" in message ? message.requestId : undefined;
    await this.sockets.authenticatedOperation(ws, requestId, "Agent Instance", AGENT_SESSION_FALLBACK_COPY, async (session) => {
      const nextPresentation = message.type === "presence_update"
        ? mergeAgentInstancePresentation(session.presentation, message)
        : undefined;
      if (message.type === "presence_update") session.run.presenceSequence = (session.run.presenceSequence ?? 0) + 1;
      const rawOutput = await this.backend.execute(session, message);
      const output = message.type === "join_channel" || message.type === "replay_channel_history"
        ? this.deduplicateCatchupEditWakes(ws, rawOutput)
        : rawOutput;
      this.sockets.sendOutput(ws, output);
      if (message.type === "presence_update") {
        const previousStatus = session.run.instanceStatus;
        if (nextPresentation) session.presentation = nextPresentation;
        else delete session.presentation;
        for (const waiter of this.reportWaiters) waiter(session);
        if (isLiveAgentStatus(message.status)) session.run.instanceStatus = message.status;
        session.lastSeenAt = new Date().toISOString();
        this.dirtyAttachments.add(ws);
        await this.onPresenceChange?.({
          reason: "update",
          session,
          status: message.status,
          previousStatus,
          ...(session.presentation?.activity ? { activity: session.presentation.activity } : {}),
        });
      }
      if (message.type === "join_channel" || message.type === "leave_channel") this.dirtyAttachments.add(ws);
      if (message.type === "client_network_sample") await this.onClientNetworkSample?.({ session, message });
      if (message.type === "unregister") {
        this.expireInstanceTraceRequests(ws, session.run.instanceId);
        this.sockets.remove(ws);
        await this.onPresenceChange?.({ reason: "disconnect", session });
      }
    });
  }

  private acceptEditWakeDelivery(ws: WebSocket, message: ChannelMessage, wakeEntityVersion?: number): boolean {
    if (!message.editedAt) return true;
    const version = isPositiveSafeInt(wakeEntityVersion) ? wakeEntityVersion : message.entityVersion;
    if (!isPositiveSafeInt(version)) return true;
    let seen = this.deliveredEditWakeVersions.get(ws);
    if (!seen) this.deliveredEditWakeVersions.set(ws, seen = new Map());
    const key = `${message.channelId}\0${message.messageId}`;
    const prev = seen.get(key);
    if (prev !== undefined && version <= prev) return false;
    boundedMapSet(seen, key, version, 256);
    return true;
  }

  private deduplicateCatchupEditWakes(
    ws: WebSocket,
    output: AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined,
  ): AgentInstanceServerMessage | readonly AgentInstanceServerMessage[] | undefined {
    if (!output) return output;
    if (Array.isArray(output)) {
      const filtered = (output as readonly AgentInstanceServerMessage[]).filter((frame) =>
        frame.type !== "channel_message_received" ||
        this.acceptEditWakeDelivery(ws, frame.message, frame.wakeEntityVersion));
      if (filtered[0]?.type === "channel_joined" && filtered[0].pendingEditCatchupCount !== undefined) {
        const remainingEditFrames = filtered.filter((frame) =>
          frame.type === "channel_message_updated" ||
          (frame.type === "channel_message_received" && Boolean(frame.message.editedAt))).length;
        const { pendingEditCatchupCount: _drop, ...joinedBase } = filtered[0];
        filtered[0] = remainingEditFrames > 0
          ? { ...joinedBase, pendingEditCatchupCount: remainingEditFrames }
          : joinedBase;
      }
      return filtered;
    }
    const single = output as AgentInstanceServerMessage;
    return single.type === "channel_message_received" &&
      !this.acceptEditWakeDelivery(ws, single.message, single.wakeEntityVersion)
      ? undefined
      : single;
  }

  private completeTraceHistory(ws: WebSocket, message: Message<"trace_history_result">): void {
    const pending = this.pendingTraceRequests.get(message.requestId);
    if (!pending || pending.socket !== ws || pending.binding.instanceId !== message.instanceId) return;
    const session = this.sockets.get(ws);
    if (!session || session.run.machineId !== pending.binding.machineId) return;
    this.finishTraceRequest(
      message.requestId,
      sanitizeAgentHostTraceHistory(message, pending.binding, pending.request) ??
        unavailableAgentHostTrace("invalid_host_response"),
    );
  }

  private failTraceRequestsForSocket(ws: WebSocket): void {
    this.finishTraceRequestsForSocket(ws, unavailableAgentHostTrace("host_offline"));
  }

  private finishTraceRequestsForSocket(ws: WebSocket, result: AgentHostTraceReadResult): void {
    for (const [requestId, pending] of this.pendingTraceRequests) {
      if (pending.socket === ws) this.finishTraceRequest(requestId, result);
    }
  }

  private retireOldestTraceWait(instanceId: string): boolean {
    for (const [requestId, pending] of this.pendingTraceRequests) {
      if (pending.binding.instanceId !== instanceId || !pending.request.waitMs) continue;
      this.finishTraceRequest(requestId, unavailableAgentHostTrace("host_timeout"));
      return true;
    }
    return false;
  }

  private finishTraceRequest(requestId: string, result: AgentHostTraceReadResult): void {
    const pending = this.pendingTraceRequests.get(requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingTraceRequests.delete(requestId);
    this.traceRequestBudget.finish(requestId);
    if (this.pendingTraceRequestIdsByKey.get(pending.key) === requestId) {
      this.pendingTraceRequestIdsByKey.delete(pending.key);
    }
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
  reason: "connect" | "update" | "disconnect";
  session: Readonly<AgentInstanceRuntimeSession>;
  status?: AgentStatus;
  previousStatus?: LiveAgentStatus;
  activity?: string;
}) => void | Promise<void>;

export type AgentInstanceClientNetworkSampleHandler = (input: {
  session: Readonly<AgentInstanceRuntimeSession>;
  message: Message<"client_network_sample">;
}) => void | Promise<void>;

export function agentInstanceHasLiveReplacement(
  sessions: Iterable<Readonly<AgentInstanceRuntimeSession>>,
  instanceId: string,
): boolean {
  const id = instanceId.trim();
  if (!id) return false;
  for (const session of sessions) {
    if (session.run.instanceId === id) return true;
  }
  return false;
}

export { agentInstanceCompatibility };

function isSessionBusy(session: Readonly<AgentInstanceRuntimeSession>): boolean {
  return session.run.instanceStatus === "busy" || session.presentation?.runtimeState?.status === "running";
}

export function agentDeliveryRecipient(session: Readonly<AgentInstanceRuntimeSession>) {
  return {
    agentName: session.principal.agentName,
    instanceId: session.run.instanceId,
    agentId: session.principal.agentId,
    channelInstanceId: session.run.channelInstanceId,
  };
}

function sameTraceHostSession(
  left: Readonly<AgentInstanceRuntimeSession>,
  right: Readonly<AgentInstanceRuntimeSession>,
): boolean {
  return left.run.instanceId === right.run.instanceId && left.run.machineId === right.run.machineId;
}

function assertRunBinding(message: AgentInstanceConnectMessage, authentication: AgentInstanceAuthorityAuthentication): void {
  const { principal, run } = authentication;
  const ctx = message.runContext ?? {};
  const pairs: readonly (readonly ["connect_message" | "authority_binding", string, boolean])[] = [
    ["connect_message", "token", Boolean(message.token.trim())],
    ["connect_message", "agentId", message.identityId === principal.agentId],
    ["connect_message", "agentName", message.name.trim() === principal.agentName],
    ...(["runId", "executionKey", "machineId"] as const).map((f) => ["connect_message", f, ctx[f] === principal[f]] as const),
    ["connect_message", "channelId", ctx.autoJoinChannelId === principal.channelId],
    ...(["runId", "agentId", "executionKey", "channelId", "machineId"] as const).map((f) => ["authority_binding", f, run[f] === principal[f]] as const),
    ["authority_binding", "instanceId", Boolean(run.instanceId)],
    ["authority_binding", "status", run.status === "starting" || run.status === "running"],
    ["authority_binding", "instanceStatus", isLiveAgentStatus(run.instanceStatus)],
  ];
  const mismatch = pairs.find(([, , ok]) => !ok);
  if (mismatch) {
    throw new RuntimeClientOperationError("agent_run_binding_mismatch", { source: mismatch[0], field: mismatch[1] as never });
  }
}

function assertSamePrincipal(expected: AgentInstanceRunPrincipal, actual: AgentInstanceRunPrincipal): void {
  for (const key of ["ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey", "channelId", "machineId"] as const) {
    if (actual[key] !== expected[key]) {
      throw new RuntimeClientOperationError("agent_run_binding_mismatch", { source: "refresh_principal", field: key });
    }
  }
}

export type AgentChannelLiveDeliveryInput = {
  deliveryKind?: "update";
  editedAt?: string;
  editedBy?: Record<string, unknown>;
  movedAt?: string;
  movedBy?: Record<string, unknown>;
  recalledAt?: string;
  deletedAt?: string;
  channelId: string;
  messageId: string;
  sequence: number;
  position?: string;
  parentMessageId?: string;
  afterMessageId?: string;
  entityVersion?: number;
  bodyHash?: string;
  body: string;
  previousBody?: string;
  from: Record<string, unknown>;
  sentAt: string;
  replyToMessageId?: string;
  replyTo?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  attachments?: unknown[];
  appMentions?: unknown[];
  wakeSubscriberInstanceIds?: readonly string[];
  attentionTargetInstanceIds?: readonly string[];
  wakeAllLiveAgents?: boolean;
  wakeOnlyTargetedSubscribers?: boolean;
  reportLiveDeliveryInventory?: boolean;
  openQuestionsByInstance?: Record<string, readonly { requestRef: string; text: string }[]>;
};

export type AgentInterruptedInstance = {
  instanceId: string;
  agentName: string;
  channelInstanceId?: string;
};

export type AgentConnectedLiveInstance = {
  instanceId: string;
  status: string;
  channelInstanceId?: string;
  lastSeenAt?: string;
  connectedAt?: string;
};

type AgentAttentionDeliveryEvent = {
  instanceId: string;
  actorName?: string;
  blockId: string;
  charOffset?: number;
  charEnd?: number;
  source: "work_delivery";
};

export type AgentChannelLiveDeliveryResult = {
  matched: number;
  delivered: number;
  interrupted: number;
  interruptedInstances?: AgentInterruptedInstance[];
  wokenInstanceIds?: string[];
  workDeliveredInstanceIds?: string[];
  connectedInstances?: AgentConnectedLiveInstance[];
};

function deliveryWasAuthoredBy(from: Record<string, unknown>, session: Readonly<AgentInstanceRuntimeSession>): boolean {
  if (from.kind !== "agent") return false;
  const instanceId = trimNonEmpty(from.instanceId);
  if (!instanceId || instanceId !== session.run.instanceId) return false;
  const agentId = session.principal.agentId;
  return from.agentId === agentId || from.identityId === agentId || from.identityId === `agent:${agentId}`;
}

function shouldWakeOnUpdate(
  input: AgentChannelLiveDeliveryInput,
  session: Readonly<AgentInstanceRuntimeSession>,
  targeted: boolean,
): boolean {
  return (input.wakeAllLiveAgents === true || targeted) && !deliveryWasAuthoredBy(input.editedBy ?? input.from, session);
}

const EXPIRED_TRACE_RESULT: AgentHostTraceReadResult = {
  availability: "expired",
  complete: false,
  events: [],
  reason: "host_expired",
};

function messageSenderFromDelivery(value: unknown): MessageSender | undefined {
  const record = plainDeliveryRecord(value);
  if (!record) return undefined;
  const kind = record.kind === "agent" || record.kind === "app" || record.kind === "user" || record.kind === "system"
    ? record.kind
    : undefined;
  const label = trimNonEmpty(record.label) ?? trimNonEmpty(record.name) ?? trimNonEmpty(record.agentName);
  if (!kind || !label) return undefined;
  return omitUndefined<MessageSender>({
    kind,
    label,
    userId: typeof record.userId === "string" ? record.userId : "",
    email: typeof record.email === "string" ? record.email : "",
    identityId: trimNonEmpty(record.identityId),
    agentName: trimNonEmpty(record.agentName),
    instanceId: trimNonEmpty(record.instanceId),
    avatarUrl: typeof record.avatarUrl === "string" && record.avatarUrl ? record.avatarUrl : undefined,
  });
}

const INLINE_JOIN_CHANNEL_KEYS = new Set([
  "requestId", "channelId", "historyLimit", "afterSequence", "afterContentRevision",
  "editedAfter", "snapshotFromSequence", "editedVersions", "editCatchupCursor",
]);

function parseOptionalEditedVersions(value: unknown): Record<string, number> | undefined | null {
  if (value === undefined) return undefined;
  const record = plainDeliveryRecord(value);
  const keys = record ? Object.keys(record) : null;
  if (!record || !keys || keys.length > 256) return null;
  const result: Record<string, number> = {};
  for (const key of keys) {
    if (!trimNonEmpty(key, 300) || !isPositiveSafeInt(record[key])) return null;
    result[key] = record[key] as number;
  }
  return result;
}

function parseInlineJoinChannel(value: unknown): Message<"join_channel"> | undefined {
  const record = plainDeliveryRecord(value);
  if (!record || Object.keys(record).some((key) => !INLINE_JOIN_CHANNEL_KEYS.has(key))) return undefined;
  if (!trimNonEmpty(record.channelId) || typeof record.historyLimit !== "number" || !Number.isFinite(record.historyLimit)) return undefined;
  if (record.requestId !== undefined && typeof record.requestId !== "string") return undefined;
  if (record.afterSequence !== undefined && (typeof record.afterSequence !== "number" || !Number.isFinite(record.afterSequence))) return undefined;
  if (record.afterContentRevision !== undefined && !isNonNegativeSafeInt(record.afterContentRevision)) return undefined;
  if (record.editedAfter !== undefined && !isValidIsoDate(record.editedAfter)) return undefined;
  if (record.snapshotFromSequence !== undefined && !isNonNegativeSafeInt(record.snapshotFromSequence)) return undefined;
  const editedVersions = parseOptionalEditedVersions(record.editedVersions);
  if (editedVersions === null) return undefined;
  const editCatchupCursor = record.editCatchupCursor === undefined ? undefined : parseEditCatchupCursor(record.editCatchupCursor, true);
  if (record.editCatchupCursor !== undefined && !editCatchupCursor) return undefined;
  return omitUndefined({
    type: "join_channel" as const,
    channelId: record.channelId as string,
    historyLimit: record.historyLimit,
    requestId: record.requestId as string | undefined,
    afterSequence: record.afterSequence as number | undefined,
    afterContentRevision: record.afterContentRevision as number | undefined,
    editedAfter: record.editedAfter as string | undefined,
    snapshotFromSequence: record.snapshotFromSequence as number | undefined,
    editedVersions,
    editCatchupCursor,
  });
}
