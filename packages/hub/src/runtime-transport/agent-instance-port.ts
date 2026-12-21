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

import {
  AgentInstanceConnectionController,
  type AgentInstanceConnectionPort,
} from "../connections/agent-instance/controller";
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
import {
  mergeAgentInstancePresentation,
  type AgentInstancePresentation,
} from "./agent-instance-presentation";

type Message<Type extends AgentInstanceClientMessage["type"]> = Extract<
  AgentInstanceClientMessage,
  { type: Type }
>;

/**
 * A running turn must finish cancelling before its live switch is applied.
 * Claude allows 10s for that cancellation and another 8s for the control
 * response, so retain enough server-side headroom for both phases.
 */
export const AGENT_INSTANCE_CONTROL_SWITCH_TIMEOUT_MS = 30_000;
/** How long a standalone turn interrupt waits for the harness to settle before reporting still-running (never escalates to stop). */
export const AGENT_INSTANCE_TURN_INTERRUPT_TIMEOUT_MS = 15_000;
/** How long a switch addressed to an Instance that is still starting waits for its first report:
 * with the switch itself it stays inside the background budget the command is answered in. */
export const AGENT_INSTANCE_STARTING_SWITCH_WAIT_MS = 15_000;
/**
 * Maximum concurrent machine-reachability reprojections per owner cell.
 * Keeps a daemon disconnect/reconnect on a busy host from saturating
 * PostgreSQL connection slots (`HUB-C9`/`CE`/`CJ`/`E5`/`EP`/`FP`/`9M`).
 */
export const REPROJECT_MACHINE_CONCURRENCY = 2;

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
    return new Promise((resolve) => {
      this.waiters.push(() => resolve(grant()));
    });
  }
}

export interface AgentInstanceRunPrincipal {
  ownerUserId: string;
  agentId: string;
  agentName: string;
  /** Profile Space signed into the Run credential. */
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
  /** Authority version claimed by this connection, retained across hibernation. */
  connectionVersion?: number;
  /**
   * How many reports this connection has made at `connectionVersion`: with it,
   * the revision of everything the connection says about its Instance.
   * Retained across hibernation, so a report never repeats a sequence.
   */
  presenceSequence?: number;
  /** Dense per-channel ordinal for `@agent:N` / memberPresence cards. */
  channelInstanceId?: string;
  cwd?: string;
  /** Server-owned Run repository, for presentation only. */
  repository?: string;
  /** Run creation timestamp captured on the first `starting -> running` connect for legacy-CLI edit catch-up. */
  initialJoinSince?: string;
  /** Exact launch-context snapshot watermark persisted on the Run for legacy-CLI edit catch-up. */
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
  /** Coarse normalized OS family (`macos | windows | linux | ios | android`), ephemeral only. */
  clientPlatform?: ClientPlatform;
  /** Coarse release track (`stable | beta | dev`), ephemeral only. */
  clientReleaseChannel?: ClientReleaseChannel;
  clientProtocolVersion?: number;
  clientCapabilities?: string[];
  presentation?: AgentInstancePresentation;
}

/** One live model/effort/interrupt control request and the exact Instance answer it is waiting for. */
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
  /** The switch cancelled a turn that was running. */
  interruptedTurn?: boolean;
  /** The Instance was busy: switch was queued for the next turn boundary. */
  queued?: boolean;
  /** Outcome for `kind: "interrupt"`. */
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

/** Every frame the Authority port answers: not the handshake, and not what only this cell serves. */
type AgentInstanceAuthorityMessage = Exclude<AgentInstanceClientMessage,
  AgentInstanceConnectMessage | Message<"ping"> | Message<"refresh_auth"> | Message<"live_output">>;

/**
 * Live output of this cell's Instances (live-output-watches.ts). A frame is
 * handed over as it arrives and never awaited: it reads and writes nothing
 * durable, and must not hold up the socket's other frames.
 */
export interface AgentInstanceLiveOutputHandler {
  frame(session: Readonly<AgentInstanceRuntimeSession>, message: Message<"live_output">): void;
  /** How long the Channel is still watched, in milliseconds; zero when it is not. */
  wantedForMs(channelId: string): number;
  /** Clear active working presence for an Instance once its turn settles idle or interrupted. */
  clearAgent?(instanceId: string, channelId: string): void;
}

export interface AgentInstanceSocketBackend {
  readDocumentWindows?: ReadDocumentWindows;
  /**
   * Park one control request until its Instance answers. Optional because only
   * the production signal composition owns the process-memory waiter registry.
   */
  awaitControlResult?(
    binding: AgentInstanceControlSwitchBinding,
    timeoutMs: number,
  ): Promise<AgentInstanceControlSwitchResult>;
  /**
   * `admit` is called once the credential names its Run's owner, before the
   * connect claims the Instance, and throws when this cell may not hold it.
   */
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
  /** How the cell tells whether a connection's machine can act on what it is sent. */
  observeMachineReachability?(reachable: (session: Readonly<AgentInstanceRuntimeSession>) => boolean): void;
  /** Only content events reach watchers. Disconnect cleanup expires replay state locally. */
  observeBlockStatePublisher?(
    publish: (frame: import("@xmatrix/protocol").HumanChannelBlockStateMessage) => void,
    forget: (channelId: string, blockId: string) => void,
  ): void;
  /** Checkpoint a connection whose machine became reachable or not, at its current report count. */
  reproject?(session: Readonly<AgentInstanceRuntimeSession>): Promise<void>;
}

export class AgentInstanceReconnectRequiredError extends Error {}

/**
 * Pure Authority composition for `/ws/agent-instances`.
 *
 * It deliberately has no legacy fallback. The controller decodes every frame.
 * Only previews and background reports may overlap. All frames go only
 * to the injected Authority port. Missing semantics fail during construction.
 */
export class AgentInstanceRuntimeTransport {
  readonly controller: AgentInstanceConnectionController;
  private readonly sockets: RuntimeSocketState<AgentInstanceRuntimeSession, AgentInstanceServerMessage>;
  /** Switches waiting for a starting Instance's first presence report. */
  private readonly reportWaiters = new Set<(session: Readonly<AgentInstanceRuntimeSession>) => void>();
  private readonly backend: AgentInstanceSocketBackend;
  private readonly authenticationSubject = "Agent Instance";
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
  private readonly terminalTraceInstanceOrder: string[] = [];
  /** Sockets whose persisted hibernation attachment changed on the last frame. */
  private readonly dirtyAttachments = new WeakSet<WebSocket>();
  /** Bounds concurrent DB writes when a machine daemon flips reachability across many sockets. */
  private readonly reprojectGate = new ConcurrencyGate(REPROJECT_MACHINE_CONCURRENCY);
  /** Sockets that already have a queued machine-reachability checkpoint waiting to start. */
  private readonly pendingReproject = new WeakSet<WebSocket>();
  /** Per-socket highest `entityVersion` already delivered as a waking edit `channel_message_received`, preventing live/join-catchup overlap from triggering two turns. */
  private readonly deliveredEditWakeVersions = new WeakMap<WebSocket, Map<string, number>>();

  constructor(
    backend: AgentInstanceSocketBackend,
    private readonly traceRequestTimeoutMs = AGENT_HOST_TRACE_REQUEST_TIMEOUT_MS,
    private readonly onPresenceChange?: AgentInstancePresenceChangeHandler,
    private readonly onClientNetworkSample?: AgentInstanceClientNetworkSampleHandler,
    /** Whether this cell may hold a socket of the owner an Instance authenticated under. */
    private readonly admit?: RuntimeSocketAdmit,
    private readonly liveOutput?: AgentInstanceLiveOutputHandler,
    private readonly keepAlive?: (task: Promise<unknown>) => void,
  ) {
    this.backend = backend;

    this.sockets = new RuntimeSocketState(
      "Agent Instance",
      (requestId, message, failure) => ({ type: "error", requestId, message, ...(failure ? { failure } : {}) }),
      async (session, details) => {
        // The disconnecting socket is already gone from `sessions`. A replacement
        // reconnect for the same Instance must not persist offline or overlay
        // disconnect over the live successor.
        if (agentInstanceHasLiveReplacement(
          Array.from(this.sockets.entries(), ([, live]) => live),
          session.run.instanceId,
        )) {
          return;
        }
        console.info("Agent transport disconnected", {
          instanceId: session.run.instanceId, runId: session.run.runId,
          code: details.code, wasClean: details.wasClean,
          connectionVersion: session.run.connectionVersion,
        });
        await this.backend.disconnected?.(session, details);
        if (agentInstanceHasLiveReplacement(
          Array.from(this.sockets.entries(), ([, live]) => live),
          session.run.instanceId,
        )) return;
        await this.onPresenceChange?.({ reason: "disconnect", session });
      },
    );

    const port: AgentInstanceConnectionPort = {
      ...this.sockets.endpointPort(),
      connect: (ws, message) => this.sockets.ordered.schedule(this.connect(ws, message)),
      ping: (ws, requestId) => { this.sockets.sendOutput(ws, { type: "pong", requestId, ts: new Date().toISOString() }); },
      refreshAuth: (ws, message) => this.sockets.ordered.schedule(this.refresh(ws, message)),
      dispatch: (ws, message) => {
        // Trace history is retained by the exact Agent host and retrieved on
        // demand. Legacy clients may still publish it, but it must not enter
        // the authenticated authority queue or the Human realtime stream.
        if (message.type === "event_publish" && message.eventType === "llm_trace") return;
        this.sockets.ordered.schedule(this.dispatch(ws, message));
      },
      // Not scheduled: it takes its turn among the socket's frames and holds none of them up.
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
  rehydrate(ws: WebSocket, value: unknown): boolean {
    const attachment = parseAgentInstanceHibernationAttachment(value);
    if (!attachment) return false;
    if (!agentInstanceCompatibility(
      attachment.session.clientVersion,
      attachment.session.clientProtocolVersion,
    ).compatible) {
      ws.close(CLIENT_UPGRADE_REQUIRED_CLOSE_CODE, "Client upgrade required");
      // Persist version-fenced offline & notify viewers so PG `data.instances`
      // never stays hollow-online after a rehydration upgrade rejection.
      const cleanup = (async () => {
        if (agentInstanceHasLiveReplacement(
          Array.from(this.sockets.entries(), ([, live]) => live),
          attachment.session.run.instanceId,
        )) return;
        await this.backend.disconnected?.(attachment.session, {
          code: CLIENT_UPGRADE_REQUIRED_CLOSE_CODE,
          reason: "Client upgrade required",
          wasClean: false,
        });
        await this.onPresenceChange?.({ reason: "disconnect", session: attachment.session });
      })().catch(() => undefined);
      this.keepAlive?.(cleanup);
      return true;
    }
    // A socket this cell may not hold is closed before it replaces anything.
    if (closedIfRefused(ws, this.admit, attachment.session.principal.ownerUserId)) return true;
    if (this.hasNewerConnection(attachment.session.run)) {
      ws.close(1000, "Replaced by newer authenticated connection");
      return true;
    }
    for (const [oldSocket, oldSession] of this.sockets.entries()) {
      if (oldSocket === ws || !sameTraceHostSession(oldSession, attachment.session)) continue;
      this.failTraceRequestsForSocket(oldSocket);
      this.sockets.remove(oldSocket);
      oldSocket.close(1000, "Replaced by exact host hibernation restore");
    }
    this.sockets.restore(ws, attachment.session);
    void this.bindLiveDelivery(ws, attachment.session);
    // Hibernation kept the socket, so the Instance never left: its viewers
    // already have its card, and what a status report needs to reach them is
    // kept in the cell's storage. Announcing a join on every wake read the
    // whole Channel and fanned out across cells for each Instance, and any
    // frame wakes the object.
    return true;
  }
  accept(ws: WebSocket): void { this.controller.socket.accept(ws); }
  handleClose(ws: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void> {
    this.failTraceRequestsForSocket(ws);
    return this.sockets.ordered.run(ws, "close", () => this.controller.socket.handleClose(ws, code, reason, wasClean), false);
  }
  handleFrame(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    const { type, dispatch } = this.controller.prepareFrame(ws, frame);
    // Only transient previews may overlap slow work/presence writes. Checkpoints,
    // session changes, disconnect and all unknown frames fence both sequences.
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

  /**
   * The machine hosting the selected connections became reachable or not;
   * nothing else about them changed. Each records that, in its socket's own
   * order with its other reports, as its next checkpoint, then shows it.
   *
   * Fanout across sockets is concurrency-bounded and coalesced while queued so
   * a daemon flap on a host with many live Instances cannot trigger a
   * PostgreSQL connection-slot storm (`HUB-C9`/`CE`/`CJ`/`E5`/`EP`/`FP`/`9M`).
   */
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
        const failure = runtimeOperationFailure(error);
        console.warn("Agent Instance machine reachability fanout failed", failure);
      });
      this.keepAlive?.(task);
      tasks.push(task);
    }
    return Promise.allSettled(tasks).then(() => undefined);
  }


  /**
   * Push one committed channel message to every live Agent Instance bound to
   * that channel. Sender kind (human/agent) is not filtered — every exact host
   * socket receives the same delivery so follow-ups cannot strand mid-session.
   * The one exception is the Instance that wrote the message: it already knows
   * what it said, and handing it back arrives as a fresh turn about itself.
   */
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
      return Promise.all([...recipients].map(async agentId => {
        const windows = await loadDocumentWindows(read, input.channelId, agentId, [input.messageId]);
        return [agentId, windows.get(input.messageId)] as const;
      })).then(entries => this.fanOutChannelMessage(input, options, new Map(entries)));
    }
    return this.fanOutChannelMessage(input, options);
  }

  private fanOutChannelMessage(
    input: AgentChannelLiveDeliveryInput,
    options?: { onAttentionDelivery?: (delivery: AgentAttentionDeliveryEvent) => void },
    documents?: ReadonlyMap<string, readonly ChannelMessage[] | undefined>,
  ): AgentChannelLiveDeliveryResult {
    const message = channelMessage({
      ...input,
      from: messageSenderFromDelivery(input.from),
    });
    if (!message || (input.deliveryKind === "update" && !isChannelMessageUpdate(message))) {
      return { matched: 0, delivered: 0, interrupted: 0 };
    }
    const channelId = message.channelId;
    const relay = crossChannelReplyRelay(input.metadata);
    // A relayed answer is work for the Instance that asked. While it is live the
    // others in its Channel only see it as context; once it is gone the answer
    // is work for whoever is here, so it is never stranded.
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
    const recordConnectedInstance = (session: Readonly<AgentInstanceRuntimeSession>) => {
      if (seenConnectedInstanceIds.has(session.run.instanceId)) return;
      seenConnectedInstanceIds.add(session.run.instanceId);
      const effectiveStatus = session.run.instanceStatus === "busy" ||
          session.presentation?.runtimeState?.status === "running"
        ? "busy"
        : session.run.instanceStatus;
      connectedInstances.push({
        instanceId: session.run.instanceId,
        status: effectiveStatus,
        ...(session.run.channelInstanceId ? { channelInstanceId: session.run.channelInstanceId } : {}),
        ...(session.lastSeenAt ? { lastSeenAt: session.lastSeenAt } : {}),
        ...(session.connectedAt ? { connectedAt: session.connectedAt } : {}),
      });
    };
    const actorNameOf = (session: Readonly<AgentInstanceRuntimeSession>): string | undefined =>
      session.principal.agentName
        ? `${session.principal.agentName}:${session.run.channelInstanceId || "1"}`
        : undefined;
    const wakeSubscribers = input.wakeSubscriberInstanceIds !== undefined
      ? new Set(input.wakeSubscriberInstanceIds)
      : null;
    const attentionTargets = input.attentionTargetInstanceIds !== undefined
      ? new Set(input.attentionTargetInstanceIds)
      : null;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.channelId !== channelId) continue;
      if (input.wakeOnlyTargetedSubscribers === true && !wakeSubscribers?.has(session.run.instanceId)) {
        continue;
      }
      if (input.deliveryKind !== "update" && deliveryWasAuthoredBy(input.from, session)) continue;
      // The Instance id alone names the replier: the relay's Agent id is the
      // sender snapshot's, which need not equal this socket principal's agentId.
      if (relay?.replierInstanceId === session.run.instanceId) continue;
      const answerIsAnothers = requesterIsLive && session.run.instanceId !== requester;
      matched += 1;
      if (input.deliveryKind === "update") {
        try {
          this.sockets.send(socket, { type: "channel_message_updated", channelId, message });
          delivered += 1;
          recordConnectedInstance(session);
          // A terminal update on a subscribed fact block wakes the explicit
          // subscribing Instance(s) as work (or all live Instances for legacy
          // pre-rollout relations that recorded no subscriber) without posting a new block.
          if (shouldWakeOnUpdate(input, session, wakeSubscribers?.has(session.run.instanceId) === true) &&
              this.acceptEditWakeDelivery(socket, message)) {
            const recipient = {
              agentName: session.principal.agentName,
              instanceId: session.run.instanceId,
              agentId: session.principal.agentId,
              channelInstanceId: session.run.channelInstanceId,
            };
            const isFactFeedUpdate = message.from.kind === "app"
              || isQuietMessage(message.metadata)
              || isSpaceLiveSourceMetadata(message.metadata);
            const explicitlyAddressed = !isFactFeedUpdate && (
              attentionTargets !== null
                ? attentionTargets.has(session.run.instanceId)
                : messageAddressesRecipient(message.body, recipient)
            );
            const interruptRequested = !isFactFeedUpdate;
            const steerAllowed = interruptRequested && !explicitlyAddressed;
            const cancelsActiveTurn = interruptRequested && !steerAllowed &&
              (session.run.instanceStatus === "busy" || session.presentation?.runtimeState?.status === "running");
            const openQuestionsForSender = input.openQuestionsByInstance?.[session.run.instanceId];
            const wakeOutbound: Extract<AgentInstanceServerMessage, { type: "channel_message_received" }> = {
              type: "channel_message_received",
              message,
              prompt: renderAgentTurnMessage(
                message,
                { ...recipient, openQuestionsForSender, document: documents?.get(recipient.agentId) },
                new Date().toISOString(),
              ),
              ackRequired: true,
              ...(interruptRequested ? { interruptRequested: true as const } : {}),
              ...(steerAllowed ? { steerAllowed: true as const } : {}),
            };
            this.sockets.send(socket, wakeOutbound);
            wokenInstanceIds.push(session.run.instanceId);
            workDeliveredInstanceIds.push(session.run.instanceId);
            if (interruptRequested) interrupted += 1;
            if (cancelsActiveTurn) {
              interruptedInstances.push({
                instanceId: session.run.instanceId,
                agentName: session.principal.agentName,
                ...(session.run.channelInstanceId ? { channelInstanceId: session.run.channelInstanceId } : {}),
              });
            }
            // Decouple diff push / wake from Trace = Attention: only an explicit
            // operational `@` addressing this Instance pulls its cursor here.
            if (explicitlyAddressed) {
              const editSpan = typeof input.previousBody === "string" && input.previousBody !== message.body
                ? computeEditCursorSpan(input.previousBody, message.body)
                : undefined;
              options?.onAttentionDelivery?.({
                instanceId: session.run.instanceId,
                ...(actorNameOf(session) ? { actorName: actorNameOf(session) } : {}),
                blockId: message.messageId,
                ...(editSpan ? { charOffset: editSpan.charOffset, charEnd: editSpan.charEnd } : {}),
                source: "work_delivery",
              });
            }
          }
        } catch {
          // Offline clients repair from authoritative history. A mutation never starts a turn.
        }
        continue;
      }
      // The receiving runtime is the only reliable authority on whether a turn
      // is active. Presence/runtime-state publication is best-effort and can
      // lag or be lost across a reconnect, so steering deliveries carry the
      // interrupt hint even when the projection says idle. An ordinary
      // message joins the active turn and only an @-address cancels it,
      // whether a person or an Agent wrote it.
      // The message is framed once for every audience and travels nested; only
      // the transport facts an Instance needs are added around it.
      const recipient = {
        agentName: session.principal.agentName,
        instanceId: session.run.instanceId,
        agentId: session.principal.agentId,
        channelInstanceId: session.run.channelInstanceId,
      };
      const targetedWork = input.wakeAllLiveAgents === true || wakeSubscribers?.has(session.run.instanceId) === true;
      const deliveryIntent = input.wakeAllLiveAgents || wakeSubscribers !== null
        ? (targetedWork ? "work" : "context")
        : answerIsAnothers ? "context" : agentChannelMessageDeliveryIntent(message, recipient);
      const interruptRequested = deliveryIntent !== "context" && !answerIsAnothers &&
        (targetedWork ? message.from.kind !== "app" && !isQuietMessage(message.metadata) : agentChannelMessageRequestsInterrupt(message, recipient));
      const addressed = attentionTargets !== null
        ? attentionTargets.has(session.run.instanceId)
        : messageAddressesRecipient(message.body, recipient);
      const steerAllowed = interruptRequested &&
        (targetedWork ? !addressed : agentChannelMessageMaySteer(message, recipient));
      const cancelsActiveTurn = interruptRequested && !steerAllowed &&
        (session.run.instanceStatus === "busy" || session.presentation?.runtimeState?.status === "running");
      const openQuestionsForSender = input.openQuestionsByInstance?.[session.run.instanceId];
      const outbound: Extract<AgentInstanceServerMessage, { type: "channel_message_received" }> = {
        type: "channel_message_received",
        message,
        prompt: renderAgentTurnMessage(
          message,
          { ...recipient, openQuestionsForSender, document: documents?.get(recipient.agentId) },
          new Date().toISOString(),
        ),
        ackRequired: true,
        ...(deliveryIntent === "context" ? { deliveryIntent } : {}),
        ...(interruptRequested ? { interruptRequested: true as const } : {}),
        ...(steerAllowed ? { steerAllowed: true as const } : {}),
      };
      try {
        this.sockets.send(socket, outbound);
        delivered += 1;
        recordConnectedInstance(session);
        if (deliveryIntent === "work") {
          workDeliveredInstanceIds.push(session.run.instanceId);
          // Decouple message push / wake from Trace = Attention: only an explicit
          // operational `@` addressing this Instance pulls its cursor here.
          if (message.from.kind !== "app" && addressed) {
            options?.onAttentionDelivery?.({
              instanceId: session.run.instanceId,
              ...(actorNameOf(session) ? { actorName: actorNameOf(session) } : {}),
              blockId: message.messageId,
              source: "work_delivery",
            });
          }
        }
        if (targetedWork) {
          wokenInstanceIds.push(session.run.instanceId);
        }
        if (interruptRequested) interrupted += 1;
        if (cancelsActiveTurn) {
          interruptedInstances.push({
            instanceId: session.run.instanceId,
            agentName: session.principal.agentName,
            ...(session.run.channelInstanceId ? { channelInstanceId: session.run.channelInstanceId } : {}),
          });
        }
      } catch {
        // Best-effort live fanout; offline sockets drop without failing the commit path.
      }
    }
    const includeInventory = input.reportLiveDeliveryInventory === true;
    return {
      matched,
      delivered,
      interrupted,
      ...(interruptedInstances.length ? { interruptedInstances } : {}),
      ...(wokenInstanceIds.length ? { wokenInstanceIds } : {}),
      ...(includeInventory && workDeliveredInstanceIds.length ? { workDeliveredInstanceIds } : {}),
      ...(includeInventory && connectedInstances.length ? { connectedInstances } : {}),
    };
  }

  /**
   * The Channel is watched for `forMs` more: tell each Instance of it here
   * whose runtime reports live output. Returns how many were told.
   */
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
      // A socket that is closing reports nothing more; its close settles it.
      return false;
    }
  }

  /**
   * Apply one `@agent:N /model|/effort` selection against the live socket.
   *
   * The Instance is the only authority on what it accepted, so this asks and
   * waits rather than recording an intent: an unanswered request is a failure,
   * not a silent switch.
   */
  /** Exact-run terminal receipt only. Retry input travels through the Run-scoped inbox. */
  deliverTurnRetry(input: { runId: string; instanceId: string; ownerUserId: string; channelId: string;
    message: Extract<AgentInstanceServerMessage, { type: "agent_turn_retry_decision" }> }): boolean {
    if (input.message.action !== "stop" || input.message.input !== undefined) return false;
    const targets = Array.from(this.sockets.entries()).filter(([, session]) =>
      session.run.runId === input.runId &&
      session.run.instanceId === input.instanceId && session.principal.ownerUserId === input.ownerUserId &&
      session.run.channelId === input.channelId &&
      session.clientCapabilities?.includes("agent_turn_retry"));
    if (targets.length !== 1) return false;
    this.sockets.send(targets[0]![0], input.message);
    return true;
  }

  /**
   * Hand one Instance the instruction to continue the turn its switches
   * cancelled, on its own socket. False when this cell holds no socket for it
   * or its runtime predates the frame; the caller then commits a durable
   * instruction to the Agent Inbox.
   */
  deliverSwitchContinuation(input: { channelId: string; instanceId: string; requestIds: string[]; prompt: string }): boolean {
    const targets = Array.from(this.sockets.entries()).filter(([, session]) =>
      session.run.instanceId === input.instanceId && session.run.channelId === input.channelId &&
      session.clientCapabilities?.includes(SWITCH_CONTINUATION_FRAME_CAPABILITY));
    if (targets.length !== 1) return false;
    this.sockets.send(targets[0]![0], { type: "agent_switch_continuation", channelId: input.channelId,
      instanceId: input.instanceId, requestIds: input.requestIds, prompt: input.prompt });
    return true;
  }

  /**
   * Hand one durable Agent Inbox wake to the targeted live Instance socket(s)
   * using the format understood by that socket.
   */
  deliverAgentInboxWake(input: {
    channelId: string;
    instanceId: string;
    wake: Extract<AgentInstanceServerMessage, { type: "agent_inbox_wake" }>;
  }): { delivered: boolean; unsupported: boolean } {
    let matched = 0;
    let delivered = 0;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.channelId !== input.channelId) continue;
      if (session.run.instanceId !== input.instanceId || input.wake.channelId !== input.channelId) continue;
      matched += 1;
      const frame = inboxDelivery(input.wake, session.clientCapabilities, session);
      if (!frame) continue;
      try {
        this.sockets.send(socket, frame);
        delivered += 1;
      } catch {
        // A closing socket reports nothing; reconnect replays from data.agent_inbox.
      }
    }
    return { delivered: delivered > 0, unsupported: matched > 0 && delivered === 0 };
  }

  async switchInstanceControl(input: {
    channelId: string;
    target: string;
    kind: "model" | "effort";
    value?: string;
    /** The runtime's catalog as the Instance row stores it. */
    reportedModels?: unknown[];
    /** The Instance's Run is recorded as starting: wait for its first report
     * instead of answering that nothing is there. */
    awaitStarting?: boolean;
    startingWaitMs?: number;
    /** Include `instanceId` / `switchRequestId` / `previousValue` even on immediate
     * (non-queued) switches so self-reconfigure callers can send a scoped continuation. */
    includeSwitchReceipt?: boolean;
  }): Promise<AgentInstanceControlSwitchOutcome> {
    const wanted = input.target.trim().toLowerCase();
    const addressed = (session: Readonly<AgentInstanceRuntimeSession>) => session.run.channelId === input.channelId &&
      (agentInstanceMentionTarget(session).toLowerCase() === wanted ||
        `${session.principal.agentId}:${session.run.channelInstanceId}`.toLowerCase() === wanted);
    const held = () => Array.from(this.sockets.entries()).filter(([, session]) => addressed(session));
    let candidates = held();
    if (candidates.length === 0 && input.awaitStarting) {
      // Its first presence report is the event: the runtime is then running
      // its loop and answers a request. The wait is only a bound on that.
      await new Promise<void>((resolve) => {
        const waiter = (session: Readonly<AgentInstanceRuntimeSession>) => { if (addressed(session)) done(); };
        const timer = setTimeout(() => done(), input.startingWaitMs ?? AGENT_INSTANCE_STARTING_SWITCH_WAIT_MS);
        const done = () => { clearTimeout(timer); this.reportWaiters.delete(waiter); resolve(); };
        this.reportWaiters.add(waiter);
      });
      candidates = held();
    }
    if (candidates.length !== 1) return { status: "no_instance" };
    const [socket, live] = candidates[0]!;
    // A cell that hibernated keeps a compact session without the runtime's
    // catalog; the Instance row still holds it, and the caller read it there.
    const session = live.presentation?.models?.length || !input.reportedModels?.length ? live
      : { ...live, presentation: { ...live.presentation,
        models: sanitizeAgentInstancePresentation({ models: input.reportedModels })?.models } };

    const catalog = routingModelOptions(session.presentation?.models);
    const options = input.kind === "model"
      ? catalog.map((option) => option.model)
      : routingModelEffortOptions(catalog, session.presentation?.pendingModel ?? session.presentation?.model);
    const current = input.kind === "model"
      ? session.presentation?.model
      : session.presentation?.effort;
    if (!input.value) {
      return {
        status: "catalog",
        options,
        ...(current ? { current } : {}),
      };
    }

    // A model is also named by any selector or display name its runtime lists for it (Claude's `opus`).
    // An Instance that has reported no catalog yet (its first turn still runs)
    // is asked as written: its runtime holds the catalog and answers for it.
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
    if (!this.backend.awaitControlResult) {
      return { status: "error", message: "This Runtime cannot apply live switches." };
    }

    const requestId = crypto.randomUUID();
    const binding: AgentInstanceControlSwitchBinding = {
      kind: input.kind,
      ownerUserId: session.principal.ownerUserId,
      agentId: session.principal.agentId,
      runId: session.principal.runId,
      instanceId: session.run.instanceId,
      requestId,
    };
    // Register before sending: a runtime fast enough to answer inside the same
    // task must still find a waiter to complete.
    const pending = this.backend.awaitControlResult(binding, AGENT_INSTANCE_CONTROL_SWITCH_TIMEOUT_MS);
    try {
      this.sockets.send(socket, input.kind === "model"
        ? { type: "agent_model_switch_requested", requestId, model: selected }
        : { type: "agent_effort_switch_requested", requestId, effort: selected });
    } catch (error) {
      void pending.catch(() => undefined);
      return {
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      };
    }

    let result: AgentInstanceControlSwitchResult;
    try {
      result = await pending;
    } catch (error) {
      return {
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      };
    }
    // A switch that cancelled a running turn owes that turn a continuation,
    // refused or not; Hub commits it once every switch in the message landed.
    const continuation = result.interruptedTurn
      ? { continuation: { instanceId: session.run.instanceId, requestId } } : {};
    if (result.error?.trim()) return { status: "error", message: result.error.trim(), ...continuation };
    const confirmed = result.value?.trim();
    if (!confirmed) {
      return { status: "error", message: "The instance did not confirm a selection.", ...continuation };
    }
    if (options.length && confirmed.toLowerCase() !== selected.toLowerCase()) {
      return {
        status: "error",
        message: `the instance confirmed \`${confirmed}\` instead of \`${selected}\`.`,
        ...continuation,
      };
    }
    return {
      status: "switched",
      selected: confirmed,
      ...(result.queued
        ? {
            instanceId: session.run.instanceId,
            nextTurn: true as const,
            switchRequestId: requestId,
            ...(current ? { previousValue: current } : {}),
            summary: `下一轮起用 ${confirmed}`,
          }
        : input.includeSwitchReceipt
          ? {
              instanceId: session.run.instanceId,
              switchRequestId: requestId,
              ...(current ? { previousValue: current } : {}),
            }
          : {}),
      ...continuation,
    };
  }

  /**
   * Interrupt exact authorized live Instances' active turns without stopping
   * their Runs or closing their sockets. The caller (Authority) has already
   * enforced permissions and resolved `instanceIds`; this cell strictly filters
   * to those exact IDs and never widens matching by name or channel wildcard.
   * Times out after 15s reporting still-running and never escalates to `/stop`.
   */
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
      const mentionTarget = agentInstanceMentionTarget(session);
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
      const requestId = crypto.randomUUID();
      const binding: AgentInstanceControlSwitchBinding = {
        kind: "interrupt",
        ownerUserId: session.principal.ownerUserId,
        agentId: session.principal.agentId,
        runId: session.principal.runId,
        instanceId,
        requestId,
      };
      const pending = this.backend.awaitControlResult(
        binding,
        input.timeoutMs ?? AGENT_INSTANCE_TURN_INTERRUPT_TIMEOUT_MS,
      );
      try {
        this.sockets.send(socket, {
          type: "agent_turn_interrupt_requested",
          requestId,
          channelId: input.channelId,
          ...(input.reason ? { reason: input.reason } : {}),
        });
      } catch (error) {
        void pending.catch(() => undefined);
        return {
          status: "error",
          instanceId,
          mentionTarget,
          message: error instanceof Error ? error.message : String(error),
        };
      }
      let result: AgentInstanceControlSwitchResult;
      try {
        result = await pending;
      } catch {
        // Timeout never escalates to stop: instance truthfully stays busy.
        return {
          status: "error",
          instanceId,
          mentionTarget,
          message: `@${mentionTarget} 仍在运行（15 秒内未完成中断结算，实例保持运行中，未自动停止）。`,
        };
      }
      const outcome = result.interruptOutcome ?? "error";
      if (outcome === "interrupted" || outcome === "idle") {
        this.liveOutput?.clearAgent?.(instanceId, input.channelId);
      }
      return {
        status: outcome,
        instanceId,
        mentionTarget,
        ...(result.executionId ? { executionId: result.executionId } : {}),
        ...(result.error?.trim() ? { message: result.error.trim() } : {}),
      };
    }));
  }

  requestTraceHistory(
    instanceId: string,
    { maxEvents, since, before, receivedOrder, waitMs: requestedWaitMs }: AgentHostTraceReadRequest,
  ): Promise<AgentHostTraceReadResult> {
    if (this.terminalTraceInstances.has(instanceId)) {
      return Promise.resolve({
        availability: "expired",
        complete: false,
        events: [],
        reason: "host_expired",
      });
    }
    const candidates = Array.from(this.sockets.entries()).filter(([, session]) =>
      session.run.instanceId === instanceId);
    if (candidates.length !== 1) return Promise.resolve(unavailableAgentHostTrace("host_offline"));
    const [socket, session] = candidates[0]!;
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
        const pending = this.pendingTraceRequests.get(requestId);
        if (!pending) return;
        this.finishTraceRequest(requestId, unavailableAgentHostTrace("host_timeout"));
      }, this.traceRequestTimeoutMs + waitMs);
      this.pendingTraceRequests.set(requestId, {
        key,
        socket,
        binding,
        request: { maxEvents: boundedMaxEvents, since, before, receivedOrder, ...(waitMs ? { waitMs } : {}) },
        timer,
        resolves: [resolve],
      });
      this.pendingTraceRequestIdsByKey.set(key, requestId);
      try {
        this.sockets.send(socket, {
          type: "trace_history_requested",
          ...(receivedOrder ? { receivedOrder } : {}),
          requestId,
          instanceId,
          maxEvents: boundedMaxEvents,
          maxBytes: AGENT_HOST_TRACE_PAGE_MAX_BYTES,
          ...(since ? { since } : {}),
          ...(before ? { before } : {}),
          ...(waitMs ? { waitMs } : {}),
        });
      } catch {
        this.finishTraceRequest(requestId, unavailableAgentHostTrace("host_offline"));
      }
    });
  }

  terminateTraceSession(instanceId: string, reason = "Stopped from xMatrix web"): boolean {
    this.rememberTerminalTraceInstance(instanceId);
    let found = false;
    for (const [socket, session] of this.sockets.entries()) {
      if (session.run.instanceId !== instanceId) continue;
      found = true;
      this.finishTraceRequestsForSocket(socket, {
        availability: "expired",
        complete: false,
        events: [],
        reason: "host_expired",
      });
      try {
        this.sockets.send(socket, { type: "shutdown_requested", reason });
      } finally {
        this.sockets.remove(socket);
        socket.close(1000, reason);
      }
      // remove()+close() skips RuntimeSocketState.disconnect, so fire the same
      // Authority + Human presence path a clean websocket close would have taken.
      // Drop the live fanout entry before presence overlay so a lingering
      // socket cannot put this Instance back on the work dock.
      const cleanup = Promise.resolve(
        this.backend.disconnected?.(session, { code: 1000, reason, wasClean: true }),
      )
        .then(() => {
          if (!agentInstanceHasLiveReplacement(this.liveSessions(), session.run.instanceId)) {
            return this.onPresenceChange?.({ reason: "disconnect", session });
          }
        })
        .catch(() => undefined);
      this.keepAlive?.(cleanup);
    }
    return found;
  }

  private async connect(ws: WebSocket, message: AgentInstanceConnectMessage): Promise<void> {
    const compatibility = agentInstanceCompatibility(
      message.runtime.clientVersion,
      message.runtime.protocolVersion,
    );
    if (!compatibility.compatible) {
      const rejectionMessage = compatibility.error || "Client upgrade required";
      this.sockets.sendOutput(ws, { type: "error", requestId: message.requestId, message: rejectionMessage });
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
        if (this.hasNewerConnection(authentication.run)) {
          throw new RuntimeClientOperationError("agent_connection_superseded");
        }
        // Authority is the live Run/Instance authority. A Runtime-local terminal fence
        // (stop/unregister) must not permanently block reborn or a later Authority-
        // authenticated live binding for the same instanceId. Successful
        // authentication clears the fence so channel continuity can reconnect;
        // pure trace reads still see host_expired until that happens.
        this.forgetTerminalTraceInstance(authentication.run.instanceId);
        failureStage = "relay.replace_connection";
        for (const [oldSocket, oldSession] of this.sockets.entries()) {
          if (oldSocket === ws || oldSession.run.instanceId !== authentication.run.instanceId) continue;
          this.failTraceRequestsForSocket(oldSocket);
          this.sockets.remove(oldSocket);
          oldSocket.close(1000, "Replaced by authenticated reconnect");
        }
        const now = new Date().toISOString();
        const clientPlatform = normalizeClientPlatform(message.runtime.platform);
        const clientReleaseChannel = inferClientReleaseChannel(
          message.runtime.clientVersion,
          message.runtime.releaseChannel,
        );
        failureStage = "relay.send_confirmation";
        this.sockets.establish(ws, {
          principal: authentication.principal,
          run: authentication.run,
          connectedAt: now,
          lastSeenAt: now,
          clientVersion: message.runtime.clientVersion,
          ...(clientPlatform ? { clientPlatform } : {}),
          ...(clientReleaseChannel ? { clientReleaseChannel } : {}),
          clientProtocolVersion: message.runtime.protocolVersion,
          clientCapabilities: message.runtime.capabilities,
          ...(authentication.presentation ? { presentation: authentication.presentation } : {}),
        }, authentication.connected);
        this.dirtyAttachments.add(ws);
        failureStage = "relay.bind_delivery";
        await this.bindLiveDelivery(ws, this.sockets.get(ws)!);
        failureStage = "relay.publish_presence";
        await this.onPresenceChange?.({ reason: "connect", session: this.sockets.get(ws)! });
        // An Instance that joins a Channel someone is already watching reports from its first turn.
        const joined = this.sockets.get(ws);
        if (joined && this.liveOutput) this.tellLiveOutputWanted(ws, joined, this.liveOutput.wantedForMs(joined.run.channelId));
        connected = true;
        setupComplete = true;
      }, () => failureStage);
    } finally {
      // Confirmation may have been sent before delivery binding failed. Do not
      // leave that half-initialized socket usable; its normal close handler
      // performs version-fenced offline cleanup without touching a successor.
      if (!setupComplete) ws.close(1011, "Agent connection setup failed");
    }
    if (connected && message.joinChannel !== undefined && this.sockets.has(ws)) {
      const inlineJoin = parseInlineJoinChannel(message.joinChannel);
      if (!inlineJoin) {
        const rawRequestId = message.joinChannel && typeof message.joinChannel === "object" && !Array.isArray(message.joinChannel)
          ? (message.joinChannel as { requestId?: unknown }).requestId : undefined;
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
    await this.sockets.authenticatedOperation(ws, message.requestId, this.authenticationSubject, "Agent session request could not be completed", async (session) => {
      let principal: AgentInstanceRunPrincipal;
      try {
        principal = await this.backend.refresh(message.token, session);
      } catch (error) {
        if (!(error instanceof AgentInstanceReconnectRequiredError)) throw error;
        if (this.sockets.has(ws)) this.sockets.sendOutput(ws, {
          type: "error", requestId: message.requestId, message: error.message,
        });
        ws.close(1012, "Refresh Agent Instance connection claim");
        return;
      }
      assertSamePrincipal(session.principal, principal);
      this.sockets.authenticationRefreshed(ws, session,
        (ts) => ({ type: "auth_refreshed", requestId: message.requestId, ts }));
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

  private async dispatch(
    ws: WebSocket,
    message: AgentInstanceAuthorityMessage,
  ): Promise<void> {
    const requestId = "requestId" in message ? message.requestId : undefined;
    await this.sockets.authenticatedOperation(ws, requestId, this.authenticationSubject, "Agent session request could not be completed", async (session) => {
      const nextPresentation = message.type === "presence_update"
        ? mergeAgentInstancePresentation(session.presentation, message)
        : undefined;
      // Each report is the connection's next: what it persists and what it
      // shows carry the same revision.
      if (message.type === "presence_update") session.run.presenceSequence = (session.run.presenceSequence ?? 0) + 1;
      const rawOutput = await this.backend.execute(session, message);
      const output = (message.type === "join_channel" || message.type === "replay_channel_history")
        ? this.deduplicateCatchupEditWakes(ws, rawOutput)
        : rawOutput;
      this.sockets.sendOutput(ws, output);
      if (message.type === "presence_update") {
        const previousStatus = session.run.instanceStatus;
        if (nextPresentation) session.presentation = nextPresentation;
        else delete session.presentation;
        for (const waiter of this.reportWaiters) waiter(session);
        if (isLiveAgentStatus(message.status)) {
          session.run.instanceStatus = message.status;
        }
        session.lastSeenAt = new Date().toISOString();
        this.dirtyAttachments.add(ws);
        await this.onPresenceChange?.({
          reason: "update",
          session,
          status: message.status,
          previousStatus,
          ...(session.presentation?.activity
            ? { activity: session.presentation.activity }
            : {}),
        });
      }
      if (message.type === "join_channel" || message.type === "leave_channel") {
        this.dirtyAttachments.add(ws);
      }
      if (message.type === "client_network_sample") {
        await this.onClientNetworkSample?.({ session, message });
      }
      if (message.type === "unregister") {
        this.rememberTerminalTraceInstance(session.run.instanceId);
        this.finishTraceRequestsForSocket(ws, {
          availability: "expired",
          complete: false,
          events: [],
          reason: "host_expired",
        });
        this.sockets.remove(ws);
        await this.onPresenceChange?.({ reason: "disconnect", session });
      }
    });
  }

  private acceptEditWakeDelivery(ws: WebSocket, message: ChannelMessage, wakeEntityVersion?: number): boolean {
    if (!message.editedAt) return true;
    const version = typeof wakeEntityVersion === "number" &&
      Number.isSafeInteger(wakeEntityVersion) &&
      wakeEntityVersion >= 1
      ? wakeEntityVersion
      : message.entityVersion;
    if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) return true;
    let seen = this.deliveredEditWakeVersions.get(ws);
    if (!seen) {
      seen = new Map();
      this.deliveredEditWakeVersions.set(ws, seen);
    }
    const key = `${message.channelId}\0${message.messageId}`;
    const prev = seen.get(key);
    if (prev !== undefined && version <= prev) return false;
    seen.set(key, version);
    if (seen.size > 256) {
      const oldest = seen.keys().next().value;
      if (oldest !== undefined) seen.delete(oldest);
    }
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
        this.acceptEditWakeDelivery(ws, frame.message, frame.wakeEntityVersion),
      );
      if (filtered[0]?.type === "channel_joined" && filtered[0].pendingEditCatchupCount !== undefined) {
        const remainingEditFrames = filtered.filter((frame) =>
          frame.type === "channel_message_updated" ||
          (frame.type === "channel_message_received" && Boolean(frame.message.editedAt)),
        ).length;
        const { pendingEditCatchupCount: _drop, ...joinedBase } = filtered[0];
        filtered[0] = remainingEditFrames > 0
          ? { ...joinedBase, pendingEditCatchupCount: remainingEditFrames }
          : joinedBase;
      }
      return filtered;
    }
    const single = output as AgentInstanceServerMessage;
    if (single.type === "channel_message_received" &&
        !this.acceptEditWakeDelivery(ws, single.message, single.wakeEntityVersion)) {
      return undefined;
    }
    return single;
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
      if (pending.socket !== ws) continue;
      this.finishTraceRequest(requestId, result);
    }
  }

  /**
   * A viewer that closed a trace leaves its live read pending here until the
   * host's wait ends, so reopening a few times used to fill the Instance's
   * budget and answer every new viewer `host_overloaded`. Answer the oldest
   * held live read early instead; a viewer still following it just reads again.
   */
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

  private rememberTerminalTraceInstance(instanceId: string): void {
    if (this.terminalTraceInstances.has(instanceId)) return;
    this.terminalTraceInstances.add(instanceId);
    this.terminalTraceInstanceOrder.push(instanceId);
    while (this.terminalTraceInstanceOrder.length > 256) {
      const expired = this.terminalTraceInstanceOrder.shift();
      if (expired) this.terminalTraceInstances.delete(expired);
    }
  }

  private forgetTerminalTraceInstance(instanceId: string): void {
    if (!this.terminalTraceInstances.delete(instanceId)) return;
    const index = this.terminalTraceInstanceOrder.indexOf(instanceId);
    if (index >= 0) this.terminalTraceInstanceOrder.splice(index, 1);
  }

  private async bindLiveDelivery(ws: WebSocket, session: AgentInstanceRuntimeSession): Promise<void> {
    // Outbound sends must not wait behind the recipient's inbound handler.
    // Two concurrent presence handlers otherwise wait on each other's queues.
    // send() is synchronous and preserves call order; the exact session fence
    // still rejects callbacks retained across close/reconnect.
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
  /** Prior live status before this `presence_update` landed (distinguishes busy->idle from idle->idle heartbeats). */
  previousStatus?: LiveAgentStatus;
  /** Ephemeral activity label from presence_update (Room-parity for human channel cards). */
  activity?: string;
}) => void | Promise<void>;

export type AgentInstanceClientNetworkSampleHandler = (input: {
  session: Readonly<AgentInstanceRuntimeSession>;
  message: Message<"client_network_sample">;
}) => void | Promise<void>;

/** True when another live socket already replaced this Instance after close. */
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

/** `<agent-name>:<channel-instance-number>` — the same label `@agent:N` addresses. */
function agentInstanceMentionTarget(session: Readonly<AgentInstanceRuntimeSession>): string {
  return `${session.principal.agentName || "agent"}:${session.run.channelInstanceId || "1"}`;
}

function sameTraceHostSession(
  left: Readonly<AgentInstanceRuntimeSession>,
  right: Readonly<AgentInstanceRuntimeSession>,
): boolean {
  return left.run.instanceId === right.run.instanceId &&
    left.run.machineId === right.run.machineId;
}

function assertRunBinding(message: AgentInstanceConnectMessage, authentication: AgentInstanceAuthorityAuthentication): void {
  const { principal, run } = authentication;
  const context = message.runContext ?? {};
  const checks = [
    ["connect_message", "token", !!message.token.trim()],
    ["connect_message", "agentId", message.identityId === principal.agentId],
    ["connect_message", "agentName", message.name.trim() === principal.agentName],
    ["connect_message", "runId", context.runId === principal.runId],
    ["connect_message", "executionKey", context.executionKey === principal.executionKey],
    ["connect_message", "channelId", context.autoJoinChannelId === principal.channelId],
    ["connect_message", "machineId", context.machineId === principal.machineId],
    ["authority_binding", "runId", run.runId === principal.runId],
    ["authority_binding", "agentId", run.agentId === principal.agentId],
    ["authority_binding", "executionKey", run.executionKey === principal.executionKey],
    ["authority_binding", "channelId", run.channelId === principal.channelId],
    ["authority_binding", "machineId", run.machineId === principal.machineId],
    ["authority_binding", "instanceId", !!run.instanceId],
    ["authority_binding", "status", ["starting", "running"].includes(run.status)],
    ["authority_binding", "instanceStatus", isLiveAgentStatus(run.instanceStatus)],
  ] as const;
  const mismatch = checks.find(([, , matches]) => !matches);
  if (mismatch) throw new RuntimeClientOperationError("agent_run_binding_mismatch", {
    source: mismatch[0], field: mismatch[1] });
}

function assertSamePrincipal(expected: AgentInstanceRunPrincipal, actual: AgentInstanceRunPrincipal): void {
  for (const key of ["ownerUserId", "agentId", "agentName", "spaceId", "runId", "executionKey", "channelId", "machineId"] as const) {
    if (actual[key] !== expected[key]) throw new RuntimeClientOperationError("agent_run_binding_mismatch", {
      source: "refresh_principal", field: key });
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
  /** Explicit subscribing Instances to wake as work (peers get silent update or context). */
  wakeSubscriberInstanceIds?: readonly string[];
  /** Explicit Instances whose attention cursor should move to `reading` on an edit wake (`[]` suppresses stale-mention yanks). */
  attentionTargetInstanceIds?: readonly string[];
  /** On `deliveryKind: "update"`, wake all live Instances in the Channel (legacy relations without subscribers). */
  wakeAllLiveAgents?: boolean;
  /** Deliver `work` ONLY to live sockets listed in `wakeSubscriberInstanceIds`, skipping all other sockets. */
  wakeOnlyTargetedSubscribers?: boolean;
  /** Include `workDeliveredInstanceIds` and `connectedInstances` in the delivery result for fallback wake routing. */
  reportLiveDeliveryInventory?: boolean;
  /** Open Norn question cards waiting on the human sender, keyed by asking Agent Instance id. */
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


/**
 * Whether this exact Instance committed the message being fanned out.
 *
 * Scoped to the Instance, never the Agent: sibling Instances of one Agent are
 * separate participants and must keep hearing each other. The Agent half is
 * read from `agentId` or `identityId`, because the product sender
 * presentation stamps `identityId` as `agent:<agentId>` for an Agent whose id
 * is not already `agent:`-prefixed (a Channel-summoned Instance is one).
 */
function deliveryWasAuthoredBy(
  from: Record<string, unknown>,
  session: Readonly<AgentInstanceRuntimeSession>,
): boolean {
  if (from.kind !== "agent") return false;
  const instanceId = typeof from.instanceId === "string" ? from.instanceId.trim() : "";
  if (!instanceId || instanceId !== session.run.instanceId) return false;
  const agentId = session.principal.agentId;
  return from.agentId === agentId ||
    from.identityId === agentId ||
    from.identityId === `agent:${agentId}`;
}

// Keep the document read and the actual wake on the same per-Instance rule.
// An editor still receives the updated row, but needs no turn prompt for it.
function shouldWakeOnUpdate(
  input: AgentChannelLiveDeliveryInput,
  session: Readonly<AgentInstanceRuntimeSession>,
  targeted: boolean,
): boolean {
  return (input.wakeAllLiveAgents === true || targeted) &&
    !deliveryWasAuthoredBy(input.editedBy ?? input.from, session);
}

function messageSenderFromDelivery(value: unknown): MessageSender | undefined {
  const record = plainDeliveryRecord(value);
  if (!record) return undefined;
  const kind = record.kind === "agent" || record.kind === "app" || record.kind === "user" || record.kind === "system"
    ? record.kind
    : undefined;
  const label = typeof record.label === "string" && record.label.trim()
    ? record.label.trim()
    : typeof record.name === "string" && record.name.trim()
      ? record.name.trim()
      : typeof record.agentName === "string" && record.agentName.trim()
        ? record.agentName.trim()
        : undefined;
  const userId = typeof record.userId === "string" ? record.userId : "";
  const email = typeof record.email === "string" ? record.email : "";
  if (!kind || !label) return undefined;
  return {
    kind,
    label,
    userId,
    email,
    ...(typeof record.identityId === "string" && record.identityId.trim()
      ? { identityId: record.identityId.trim() }
      : {}),
    ...(typeof record.agentName === "string" && record.agentName.trim()
      ? { agentName: record.agentName.trim() }
      : {}),
    ...(typeof record.instanceId === "string" && record.instanceId.trim()
      ? { instanceId: record.instanceId.trim() }
      : {}),
    ...(typeof record.avatarUrl === "string" && record.avatarUrl
      ? { avatarUrl: record.avatarUrl }
      : {}),
  };
}

const INLINE_JOIN_CHANNEL_KEYS = new Set([
  "requestId",
  "channelId",
  "historyLimit",
  "afterSequence",
  "afterContentRevision",
  "editedAfter",
  "snapshotFromSequence",
  "editedVersions",
  "editCatchupCursor",
]);

function parseOptionalEditCatchupCursor(value: unknown): { editedAt: string; sequence: number } | undefined | null {
  if (value === undefined) return undefined;
  const record = plainDeliveryRecord(value);
  if (!record || Object.keys(record).some((k) => k !== "editedAt" && k !== "sequence")) return null;
  if (typeof record.editedAt !== "string" || !Number.isFinite(Date.parse(record.editedAt))) return null;
  if (typeof record.sequence !== "number" || !Number.isSafeInteger(record.sequence) || record.sequence < 0) return null;
  return { editedAt: new Date(Date.parse(record.editedAt)).toISOString(), sequence: record.sequence };
}

function parseOptionalEditedVersions(value: unknown): Record<string, number> | undefined | null {
  if (value === undefined) return undefined;
  const record = plainDeliveryRecord(value);
  if (!record) return null;
  const keys = Object.keys(record);
  if (keys.length > 256) return null;
  const result: Record<string, number> = {};
  for (const key of keys) {
    if (!key.trim() || key.length > 300) return null;
    const version = record[key];
    if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) return null;
    result[key] = version;
  }
  return result;
}

function parseInlineJoinChannel(value: unknown): Message<"join_channel"> | undefined {
  const record = plainDeliveryRecord(value);
  if (!record || Object.keys(record).some((key) => !INLINE_JOIN_CHANNEL_KEYS.has(key))) return undefined;
  if (typeof record.channelId !== "string" || !record.channelId.trim()) return undefined;
  if (typeof record.historyLimit !== "number" || !Number.isFinite(record.historyLimit)) return undefined;
  if (record.requestId !== undefined && typeof record.requestId !== "string") return undefined;
  if (record.afterSequence !== undefined && (typeof record.afterSequence !== "number" || !Number.isFinite(record.afterSequence))) {
    return undefined;
  }
  if (record.afterContentRevision !== undefined &&
      (typeof record.afterContentRevision !== "number" || !Number.isSafeInteger(record.afterContentRevision) || record.afterContentRevision < 0)) {
    return undefined;
  }
  if (record.editedAfter !== undefined &&
      (typeof record.editedAfter !== "string" || !Number.isFinite(Date.parse(record.editedAfter)))) {
    return undefined;
  }
  if (record.snapshotFromSequence !== undefined &&
      (typeof record.snapshotFromSequence !== "number" || !Number.isSafeInteger(record.snapshotFromSequence) || record.snapshotFromSequence < 0)) {
    return undefined;
  }
  const editedVersions = parseOptionalEditedVersions(record.editedVersions);
  if (editedVersions === null) return undefined;
  const editCatchupCursor = parseOptionalEditCatchupCursor(record.editCatchupCursor);
  if (editCatchupCursor === null) return undefined;
  return {
    type: "join_channel",
    channelId: record.channelId,
    historyLimit: record.historyLimit,
    ...(record.requestId !== undefined ? { requestId: record.requestId } : {}),
    ...(record.afterSequence !== undefined ? { afterSequence: record.afterSequence } : {}),
    ...(record.afterContentRevision !== undefined ? { afterContentRevision: record.afterContentRevision } : {}),
    ...(record.editedAfter !== undefined ? { editedAfter: record.editedAfter } : {}),
    ...(record.snapshotFromSequence !== undefined ? { snapshotFromSequence: record.snapshotFromSequence } : {}),
    ...(editedVersions !== undefined ? { editedVersions } : {}),
    ...(editCatchupCursor !== undefined ? { editCatchupCursor } : {}),
  };
}
