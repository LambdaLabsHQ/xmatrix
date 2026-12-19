import {
  AgentInstanceRuntimeTransport,
  type AgentChannelLiveDeliveryInput,
  type AgentChannelLiveDeliveryResult,
  type AgentInstancePresenceChangeHandler,
  type AgentInstanceSocketBackend,
  type AgentInstanceRuntimeSession,
} from "./agent-instance-port";
import {
  HumanRuntimeTransport,
  type HumanChannelFocusHandler,
  type HumanChannelLiveDeliveryInput,
  type HumanChannelLiveDeliveryResult,
  type HumanSocketBackend,
} from "./human-port";
import type { RuntimeSocketAdmit } from "./runtime-socket-admission";
import { isLiveAgentStatus, type AgentRuntimeWaiting, type AgentStatus } from "@xmatrix/protocol";
import type {
  MachineDaemonCliReleaseNotice,
  MachineDaemonServerMessage,
  MachineDaemonWarmStandbyCommand,
} from "@xmatrix/protocol/connections/machine-daemon";
import type { ChannelAgentPresenceDelivery } from "./channel-agent-presence-delivery";
import { ChannelLiveOutput, type ChannelLiveWatch, type LiveWatchStorage } from "./live-output-watches";
import type { InstanceLiveDelivery } from "./live-output-delivery";
import type { AgentAttentionDelivery } from "./agent-attention";
import type { AgentWaitingResolution } from "./working-presence-waiting";
import { MachineDaemonRuntimeTransport, sameRouteIdentity, type MachineDaemonSocketBackend,
  type MachineDaemonRouteIdentity } from "./machine-daemon-port";
import type {
  HumanChannelCatalogChangedMessage,
  HumanTraceAccessServerMessage,
  HumanWorkspaceResourceChangedMessage,
} from "@xmatrix/protocol/connections/human";
import type { HumanProjectionPublishResult } from "../connections/human/registry";
import type { AgentHostTraceReadRequest, AgentHostTraceReadResult } from "../agent-host-trace";
import {
  liveAgentMachineRoute,
  liveAgentSessionSnapshots,
  type LiveAgentMachineRoute,
  type LiveAgentSessionSelection,
} from "./agent-presence-snapshot";

export const RELAY_RUNTIME_HUMAN_CONNECT_PATH = "/internal/product-connect/human";
export const RELAY_RUNTIME_AGENT_INSTANCE_CONNECT_PATH = "/internal/product-connect/agent-instance";
export const RELAY_RUNTIME_MACHINE_DAEMON_CONNECT_PATH = "/internal/product-connect/machine-daemon";
export const RELAY_RUNTIME_MACHINE_DAEMON_CLAIM_PATH = "/internal/product-control/machine-daemon-claim";
export const RELAY_RUNTIME_MACHINE_DAEMON_DELIVER_PATH = "/internal/product-control/machine-daemon-deliver";
export const RELAY_RUNTIME_MACHINE_DAEMON_WAIT_PATH = "/internal/product-control/machine-daemon-wait";
/** An Agent's request to read a page through its owner's browser waits here for the answer (browser-read.ts). */
export const RELAY_RUNTIME_BROWSER_READ_WAIT_PATH = "/internal/product-control/browser-read-wait";
export const RELAY_RUNTIME_BROWSER_READ_ANSWER_PATH = "/internal/product-control/browser-read-answer";
export const RELAY_RUNTIME_CLI_RELEASE_NOTICE_PATH = "/internal/product-control/cli-release-notice";
export const RELAY_RUNTIME_CLI_UPDATE_CHECK_PATH = "/internal/product-control/cli-update-check";
export const RELAY_RUNTIME_STANDBY_STATUS_PATH = "/internal/product-control/standby-status";
export const RELAY_RUNTIME_WARM_STANDBY_PATH = "/internal/product-control/warm-standby";
export const RELAY_RUNTIME_AGENT_TRACE_TERMINATE_PATH = "/internal/product-trace/instance-terminal";
export const RELAY_RUNTIME_CHANNEL_MESSAGE_PATH = "/internal/product/channel-message";
export const RELAY_RUNTIME_BLOCK_VIEW_FRAME_PATH = "/internal/product/block-view-frame";
export const RELAY_RUNTIME_HUMAN_OBSERVABLE_EVENT_PATH = "/internal/product-human/observable-event";
export const RELAY_RUNTIME_CHANNEL_OBSERVABLE_EVENT_PATH = "/internal/product/channel-observable-event";

export interface RelayRuntimeProductPortFactory {
  human(): HumanSocketBackend;
  agentInstance(): AgentInstanceSocketBackend;
  machineDaemon(terminateInstance?: (instanceId: string) => void,
    quotaChanged?: (route: { ownerUserId: string; machineId: string }) => Promise<void>): MachineDaemonSocketBackend;
  /** Who may see a Channel of this Space may have changed. */
  onChannelCatalogChanged?: (spaceId: string) => void;
  /** A person opened a Channel on one socket (human-port.ts). */
  onChannelFocus?: HumanChannelFocusHandler;
  /** What live output needs from outside this cell; without it no watch is granted. */
  liveOutput?: RelayRuntimeLiveOutputPort;
  /** A daemon read its machine's quota again: the owner's Agents show the new reading. */
  onRegistrationQuotaChange?: (input: { ownerUserId: string;
    deliver: (userId: string, message: import("@xmatrix/protocol/connections/human").HumanServerMessage) => boolean;
  }) => Promise<void>;
  onAgentPresenceChange?: (input: {
    reason: "connect" | "update" | "disconnect";
    session: Readonly<AgentInstanceRuntimeSession>;
    status?: AgentStatus;
    activity?: string;
    deliver: (userId: string, message: import("@xmatrix/protocol/connections/human").HumanServerMessage) => boolean;
    /**
     * A status report for one conversation: the card and the whole Channel at
     * once where it is shown (or the client takes no digest), otherwise only
     * the card, in the socket's digest.
     */
    deliverAgentPresence: (
      userId: string,
      channelId: string,
      card: Extract<import("@xmatrix/protocol/connections/human").HumanServerMessage, { type: "enhanced_presence" }> | undefined,
      channel: Extract<import("@xmatrix/protocol/connections/human").HumanServerMessage, { type: "channel_updated" }> | undefined,
    ) => boolean;
    /** A Channel snapshot that speaks only for its Agents, to the user's sockets that read that (human-port.ts). */
    deliverPresenceChannel: (
      userId: string,
      channel: Extract<import("@xmatrix/protocol/connections/human").HumanServerMessage, { type: "channel_updated" }>,
    ) => boolean;
    /**
     * Whether the Machine Daemon hosting a live Instance's Run is reachable.
     * Presence only: an unreachable machine projects its Instances `offline`.
     */
    machineReachable?: (session: Readonly<AgentInstanceRuntimeSession>) => boolean;
  }) => void | Promise<void>;
}

/** The authority and the other cells, as live output uses them (live-output-watches.ts). */
export interface RelayRuntimeLiveOutputPort {
  /**
   * Reads the Channel as this person now. Undefined when they may not read
   * it; otherwise its Space and the owners of its Instances, whose cells hold
   * those Instances' sockets.
   */
  authorizeWatch(input: { userId: string; channelId: string }):
    Promise<{ spaceId: string; instanceOwnerUserIds: readonly string[]; canWrite?: boolean } | undefined>;
  /** Tells the other cells holding the Channel's Instances of a watch this cell authorized. */
  registerWatch(watch: ChannelLiveWatch, instanceOwnerUserIds: readonly string[]): void;
  /** Whether this person's sockets live in another cell than this one. */
  inAnotherCell(userId: string): boolean;
  /** Sends one frame, as its JSON text, to a person's own cell. */
  deliverFrame(userId: string, encodedFrame: string): void;
  /** Sends an urgent snapshot batch immediately without the cross-cell coalescing delay. */
  deliverFramesImmediate?(userId: string, encodedFrames: readonly string[]): void;
  /** Optional cached list of Human userIds authorized to view `channelId` for cross-cell Human fan-out. */
  resolveChannelViewers?(channelId: string): Promise<readonly string[]>;
  /** Resolves structured `waitingOn` (pending user card, `⟦say wait⟧`, CI subscription) for a waiting Run. */
  resolveAgentWaiting?(input: {
    spaceId: string;
    channelId: string;
    runId: string;
    agentId: string;
    instanceId: string;
    waiting: AgentRuntimeWaiting;
    activeMessageId?: string;
  }): Promise<AgentWaitingResolution | undefined>;
}

export interface RelayRuntimeProductDurableObjectContext {
  acceptWebSocket(socket: WebSocket): void;
  getWebSockets(): WebSocket[];
  /** When the platform last auto-answered this socket's heartbeat (Durable Object state). */
  getWebSocketAutoResponseTimestamp?(socket: WebSocket): Date | null;
  /** Optional cell storage so active live watches survive Durable Object hibernation. */
  storage?: LiveWatchStorage;
  /** Keeps the cell alive for background persistence (Durable Object waitUntil). */
  waitUntil?(task: Promise<unknown>): void;
}

/** Explicit dependency-injection factory; production route selection remains outside this module. */
export function createRelayRuntimeProductAdapter(
  context: RelayRuntimeProductDurableObjectContext,
  factory: RelayRuntimeProductPortFactory,
  options: {
    /** Whether this cell may hold a socket of an owner (runtime-socket-admission.ts). */
    admit?: RuntimeSocketAdmit;
  } = {},
): RelayRuntimeProductCallbackAdapter {
  let agentInstance!: AgentInstanceRuntimeTransport;
  let machineDaemon!: MachineDaemonRuntimeTransport;
  // Hibernation restore brings sockets back in no promised order, so an
  // Instance may return before its daemon. Until restore finishes, no machine
  // is called unreachable on that evidence alone.
  const restore = { pending: true };
  const machineReachable = (route: LiveAgentMachineRoute) =>
    restore.pending || machineDaemon.isRouteReachable(route);
  const cells = factory.liveOutput;
  const liveOutput = new ChannelLiveOutput({
    want: (channelId, forMs) => { agentInstance.wantLiveOutput(channelId, forMs); },
    deliverLocal: (userId, frames) => { human.deliverInstanceLive(userId, frames); },
    ...(context.storage ? { storage: context.storage } : {}),
    ...(context.waitUntil ? { keepAlive: (task) => context.waitUntil!(task) } : {}),
    ...(cells ? { remote: {
      holds: (userId) => cells.inAnotherCell(userId),
      deliver: (userId, encodedFrame) => cells.deliverFrame(userId, encodedFrame),
      ...(cells.deliverFramesImmediate ? {
        deliverImmediate: (userId: string, encodedFrames: readonly string[]) =>
          cells.deliverFramesImmediate!(userId, encodedFrames),
      } : {}),
    } } : {}),
  });
  const grantAuthorizedWatch = (
    watch: ChannelLiveWatch,
    instanceOwnerUserIds: readonly string[],
    now: number,
    canWrite?: boolean,
    direct?: {
      send?: (message: import("@xmatrix/protocol/connections/human").HumanServerMessage) => void;
      skipLocalReplay?: boolean;
    },
  ): void => {
    const localOnly = !cells || instanceOwnerUserIds.every((owner) => !cells.inAnotherCell(owner));
    // This cell holds the watcher's own Instances, now or once one starts.
    const skipDeliver = Boolean(direct?.send || direct?.skipLocalReplay);
    liveOutput.grant(watch, now, {
      authAt: now,
      localOnly,
      ...(canWrite !== undefined ? { canWrite } : {}),
      ...(skipDeliver ? { skipDeliver: true } : {}),
    });
    if (direct?.send && !direct.skipLocalReplay) {
      for (const frame of liveOutput.snapshotFrames(watch.channelId, now)) {
        direct.send(frame);
      }
    }
    cells?.registerWatch(watch, instanceOwnerUserIds);
  };
  /** Short-lived in-cell viewer snapshot for disconnect/commit draft cleanup without extra DB reads. */
  const knownChannelViewers = new Map<string, readonly string[]>();
  const resolveViewers = async (channelId: string): Promise<readonly string[] | undefined> => {
    if (!cells?.resolveChannelViewers) return undefined;
    try {
      const viewers = await cells.resolveChannelViewers(channelId);
      if (knownChannelViewers.size >= 256 && !knownChannelViewers.has(channelId)) {
        knownChannelViewers.delete(knownChannelViewers.keys().next().value!);
      }
      knownChannelViewers.set(channelId, viewers);
      return viewers;
    } catch {
      return knownChannelViewers.get(channelId);
    }
  };
  const ensureHumanWatch = async (userId: string, channelId: string, now: number): Promise<boolean> => {
    if (liveOutput.hasWatch(channelId, userId, now)) return true;
    const read = await cells!.authorizeWatch({ userId, channelId });
    if (!read) return false;
    grantAuthorizedWatch({ channelId, spaceId: read.spaceId, userId }, read.instanceOwnerUserIds, now, read.canWrite);
    return true;
  };
  const human: HumanRuntimeTransport = new HumanRuntimeTransport(factory.human(), {
    ...(options.admit ? { admit: options.admit } : {}),
    ...(factory.onChannelFocus ? { onChannelFocus: factory.onChannelFocus } : {}),
    ...(cells ? {
      onFastFocusReplay: ({ userId, channelId, send }) => {
        const now = Date.now();
        const localRenewal = liveOutput.canRenewLocally(channelId, userId, now);
        if (!localRenewal) return false;
        liveOutput.grant({ channelId, spaceId: localRenewal.spaceId, userId }, now, {
          authAt: localRenewal.authAt,
          localOnly: true,
          skipDeliver: true,
        });
        for (const frame of liveOutput.snapshotFrames(channelId, now)) send(frame);
        return true;
      },
      onFocusLiveWatch: ({ userId, channelId, spaceId, instanceOwnerUserIds, canWrite, send, skipLocalReplay }) => {
        grantAuthorizedWatch(
          { channelId, spaceId, userId },
          instanceOwnerUserIds,
          Date.now(),
          canWrite,
          { ...(send ? { send } : {}), ...(skipLocalReplay ? { skipLocalReplay: true } : {}) },
        );
      },
      onChannelLiveWatch: async ({ userId, channelId }) => {
        const now = Date.now();
        const localRenewal = liveOutput.canRenewLocally(channelId, userId, now);
        if (localRenewal) {
          liveOutput.grant({ channelId, spaceId: localRenewal.spaceId, userId }, now, {
            authAt: localRenewal.authAt,
            localOnly: true,
          });
          return true;
        }
        const read = await cells.authorizeWatch({ userId, channelId });
        if (!read) return false;
        grantAuthorizedWatch({ channelId, spaceId: read.spaceId, userId }, read.instanceOwnerUserIds, now, read.canWrite);
        return true;
      },
      onHumanWorkingPresence: async ({ userId, userName, channelId, presence }) => {
        const now = Date.now();
        if (!(await ensureHumanWatch(userId, channelId, now))) return false;
        const viewers = await resolveViewers(channelId);
        liveOutput.updateHumanPresence(
          { userId, ...(userName ? { userName } : {}), channelId },
          presence,
          now,
          viewers,
        );
        return true;
      },
      onHumanLiveBlockDraft: async ({ userId, userName, channelId, draft }) => {
        const now = Date.now();
        if (!(await ensureHumanWatch(userId, channelId, now))) return "not_found";
        if (!liveOutput.canWrite(channelId, userId, now)) return "forbidden";
        const viewers = await resolveViewers(channelId);
        liveOutput.updateHumanLiveBlockDraft(
          { userId, ...(userName ? { userName } : {}), channelId },
          draft,
          now,
          viewers,
        );
        return "ok";
      },
      onHumanDisconnected: (userId) => {
        liveOutput.clearHumanLiveBlockDrafts(userId, Date.now(), (channelId) => knownChannelViewers.get(channelId));
      },
    } : {}),
  });
  const agentActorName = (session: Readonly<{ principal: { agentName: string }; run: { channelInstanceId?: string } }>) =>
    session.principal.agentName ? `${session.principal.agentName}:${session.run.channelInstanceId || "1"}` : undefined;
  const agentPresenceChange: AgentInstancePresenceChangeHandler = async (input) => {
    const { reason, session, status, previousStatus } = input;
    const instanceId = session.run.instanceId;
    const channelId = session.run.channelId;
    if (reason === "disconnect" || status === "offline") {
      liveOutput.clearAgentByInstanceId(instanceId);
    } else if (session.presentation?.runtimeState?.waiting) {
      const waiting = session.presentation.runtimeState.waiting;
      const activeMessageId = session.presentation.runtimeState.activeMessageId;
      const trace = liveOutput.agentTrace(instanceId);
      const currentTraceBlockId = trace?.containerKind === "channel" && trace.containerId === channelId
        ? trace.blockId
        : undefined;
      const waitingFallbackBlockId = currentTraceBlockId ?? activeMessageId;
      let resolved: AgentWaitingResolution | undefined;
      try {
        resolved = await cells?.resolveAgentWaiting?.({
          spaceId: session.principal.spaceId,
          channelId,
          runId: session.run.runId,
          agentId: session.principal.agentId,
          instanceId,
          waiting,
          ...(waitingFallbackBlockId ? { activeMessageId: waitingFallbackBlockId } : {}),
        });
      } catch (error) {
        console.warn("Could not resolve structured waitingOn for working presence", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      }
      if (session.presentation?.runtimeState?.waiting === waiting) {
        const blockId = resolved?.blockId ?? waitingFallbackBlockId;
        liveOutput.updateAgentWaiting(
          { instanceId, channelId, actorName: agentActorName(session) },
          waiting,
          {
            ...(blockId ? { blockId } : {}),
            ...(resolved?.waitingOn ? { waitingOn: resolved.waitingOn } : {}),
            ...(resolved?.object ? { object: resolved.object } : {}),
          },
        );
      }
    } else if (status === "idle") {
      // Only transition active working traces to resting idle when the Agent
      // left a busy/active work state. A periodic idle->idle presence heartbeat
      // must never clobber a freshly delivered `verb: "reading"` attention cursor.
      const currentVerb = liveOutput.agentAttentionVerb(instanceId);
      if (previousStatus === "busy" || (currentVerb !== undefined && currentVerb !== "reading" && currentVerb !== "idle")) {
        liveOutput.clearAgent(instanceId, channelId, Date.now(), { preserveRestingTrace: true });
      } else if (currentVerb === undefined && session.presentation?.runtimeState?.activeMessageId) {
        liveOutput.seedAgentResting({
          instanceId,
          channelId,
          actorName: agentActorName(session),
          blockId: session.presentation.runtimeState.activeMessageId,
        });
      }
    } else if ((reason === "connect" || status === "online") && session.presentation?.runtimeState?.activeMessageId) {
      liveOutput.seedAgentResting({
        instanceId,
        channelId,
        actorName: agentActorName(session),
        blockId: session.presentation.runtimeState.activeMessageId,
      });
    }
    if (factory.onAgentPresenceChange) {
      await factory.onAgentPresenceChange({
        ...input,
        deliver: (userId, message) => human.deliverToUser(userId, message),
        deliverAgentPresence: (userId, chId, card, channel) =>
          human.deliverAgentPresence(userId, chId, card, channel),
        deliverPresenceChannel: (userId, channel) => human.deliverPresenceChannel(userId, channel),
        machineReachable: (live) => machineReachable(liveAgentMachineRoute(live)),
      });
    }
  };
  const agentBackend = factory.agentInstance();
  agentBackend.observeMachineReachability?.((session) => machineReachable(liveAgentMachineRoute(session)));
  agentBackend.observeBlockStatePublisher?.(
    (frame) => liveOutput.publishBlockState(frame),
    (channelId, blockId) => liveOutput.forgetBlockState(channelId, blockId),
  );
  agentInstance = new AgentInstanceRuntimeTransport(
    agentBackend,
    undefined,
    agentPresenceChange,
    async ({ session, message }) => {
      human.deliverToUser(session.principal.ownerUserId, {
        type: "observable_event",
        event: {
          id: crypto.randomUUID(),
          type: "client_network_sample",
          workspaceUserId: session.principal.ownerUserId,
          agentId: session.principal.agentId,
          agentName: session.principal.agentName,
          channelId: message.channelId,
          metadata: {
            clientKind: message.clientKind,
            mode: message.mode,
            networkState: message.networkState,
            result: message.result,
            instanceId: session.run.instanceId,
            reconnectAttempt: message.reconnectAttempt,
            lastServerActivityAgeMs: message.lastServerActivityAgeMs,
            reason: message.reason,
            latencyMs: message.latencyMs,
            entryCount: message.entryCount,
          },
          timestamp: new Date().toISOString(),
        },
      });
    },
    options.admit,
    {
      frame: (session, message) => liveOutput.frame(
        {
          instanceId: session.run.instanceId,
          channelId: session.run.channelId,
          actorName: agentActorName(session),
          ...(session.presentation?.runtimeState?.activeMessageId
            ? { activeMessageId: session.presentation.runtimeState.activeMessageId }
            : {}),
          ...(session.presentation?.runtimeState?.waiting ? { preserveWaiting: true } : {}),
        },
        message,
      ),
      wantedForMs: (channelId) => liveOutput.wantedForMs(channelId),
      clearAgent: (instanceId, channelId) =>
        liveOutput.clearAgent(instanceId, channelId, Date.now(), { preserveRestingTrace: true }),
    },
    context.waitUntil ? (task) => context.waitUntil!(task) : undefined,
  );
  machineDaemon = new MachineDaemonRuntimeTransport(
    factory.machineDaemon(instanceId => {
      liveOutput.clearAgentByInstanceId(instanceId);
      agentInstance.terminateTraceSession(instanceId, "Agent run ended on its authenticated host");
    }, async route => {
      await factory.onRegistrationQuotaChange?.({ ownerUserId: route.ownerUserId,
        deliver: (userId, message) => human.deliverToUser(userId, message) });
    }),
    (instanceId) => {
      liveOutput.clearAgentByInstanceId(instanceId);
      agentInstance.terminateTraceSession(instanceId, "Stopped by Machine Daemon");
    },
    (route) => {
      // The Instances on this machine did not change; how they must be shown did.
      if (restore.pending) return;
      agentInstance.reprojectMachine((session) => sameRouteIdentity(liveAgentMachineRoute(session), route));
    },
    options.admit,
  );
  const adapter = new RelayRuntimeProductCallbackAdapter(
    context,
    human,
    agentInstance,
    machineDaemon,
    (spaceId) => {
      // Who may read a Channel of this Space may have changed: its watches end before anything else is done.
      liveOutput.forgetSpace(spaceId);
      factory.onChannelCatalogChanged?.(spaceId);
    },
    liveOutput,
  );
  restore.pending = false;
  return adapter;
}

type ProductSocketKind = "human" | "agent" | "daemon";

interface ProductSocketDomain {
  readonly kind: ProductSocketKind;
  readonly path: string;
  readonly transport: {
    rehydrate(socket: WebSocket, attachment: unknown): boolean;
    session(socket: WebSocket): unknown;
    accept(socket: WebSocket): void;
    handleFrame(socket: WebSocket, message: string | ArrayBuffer): Promise<void>;
    handleClose(socket: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void>;
    hibernationAttachment(socket: WebSocket): unknown;
    consumeAttachmentDirty?: (socket: WebSocket) => boolean;
  };
}

/**
 * Durable Object callback adapter for the three independent product socket
 * domains. Each domain keeps its own transport; this class only routes
 * RelayRuntime's internal paths and WebSocket callbacks to the transport that
 * owns the socket. It defines no shared principal, session, attachment,
 * protocol or lifecycle model.
 */
export class RelayRuntimeProductCallbackAdapter {
  private readonly socketDomains = new WeakMap<WebSocket, ProductSocketDomain>();
  private readonly domains: readonly ProductSocketDomain[];

  constructor(
    private readonly context: RelayRuntimeProductDurableObjectContext,
    private readonly human: HumanRuntimeTransport,
    private readonly agentInstance: AgentInstanceRuntimeTransport,
    private readonly machineDaemon: MachineDaemonRuntimeTransport,
    private readonly onChannelCatalogChanged?: (spaceId: string) => void,
    private readonly liveOutput?: ChannelLiveOutput,
  ) {
    this.domains = [
      { kind: "human", path: RELAY_RUNTIME_HUMAN_CONNECT_PATH, transport: human },
      { kind: "agent", path: RELAY_RUNTIME_AGENT_INSTANCE_CONNECT_PATH, transport: agentInstance },
      { kind: "daemon", path: RELAY_RUNTIME_MACHINE_DAEMON_CONNECT_PATH, transport: machineDaemon },
    ];
    for (const socket of context.getWebSockets()) {
      const attachment = socket.deserializeAttachment();
      // Only a product-domain attachment belongs to this adapter; other Runtime
      // attachment families stay with their own callback path.
      if (!isProductHibernationAttachment(attachment)) continue;
      if (!this.rehydrate(socket, attachment)) {
        socket.close(1008, "Invalid product hibernation attachment");
      }
    }
  }

  private rehydrate(socket: WebSocket, attachment: unknown): boolean {
    for (const domain of this.domains) {
      if (!domain.transport.rehydrate(socket, attachment)) continue;
      // Stale same-route hibernation may be accepted and closed without a
      // session; only live owners enter the ownership map.
      if (domain.transport.session(socket)) this.socketDomains.set(socket, domain);
      return true;
    }
    return false;
  }

  owns(socket: WebSocket): boolean {
    return this.socketDomains.has(socket);
  }

  liveHumanSessions() {
    return this.human.liveSessions();
  }

  /** Hands a page-read request to the user's live clients; false when none is connected here. */
  requestHumanBrowserRead(userId: string, message: import("@xmatrix/protocol").HumanBrowserReadRequestedMessage): boolean {
    return this.human.deliverToUser(userId, message);
  }

  /** Which product socket family `socket` belongs to, for observation only. */
  socketKind(socket: WebSocket): ProductSocketKind | "other" {
    return this.socketDomains.get(socket)?.kind ?? "other";
  }

  /** The live daemon socket's CLI version on a route; null when none is open here. Observation only. */
  machineDaemonRouteClientVersion(route: { ownerUserId: string; machineId: string; hostId: string }): string | null {
    return this.machineDaemon.liveRouteClientVersion(route);
  }

  liveAgentSessions(selection?: LiveAgentSessionSelection) {
    return liveAgentSessionSnapshots(this.agentInstance.liveSessions(), selection,
      (route) => this.machineDaemon.isRouteReachable(route));
  }

  publishHumanTraceAccess(
    message: HumanTraceAccessServerMessage,
  ): HumanProjectionPublishResult {
    return this.human.publishTraceAccess(message);
  }

  publishHumanChannelCatalogChanged(
    message: HumanChannelCatalogChangedMessage,
    recipientUserIds: readonly string[],
  ): HumanProjectionPublishResult {
    this.onChannelCatalogChanged?.(message.spaceId);
    return this.human.publishChannelCatalogChanged(message, recipientUserIds);
  }

  publishHumanWorkspaceResourceChanged(
    message: HumanWorkspaceResourceChangedMessage,
    recipientUserIds: readonly string[],
  ): HumanProjectionPublishResult {
    return this.human.publishWorkspaceResourceChanged(message, recipientUserIds);
  }

  requestAgentTraceHistory(
    instanceId: string,
    request: AgentHostTraceReadRequest,
  ): Promise<AgentHostTraceReadResult> {
    return this.agentInstance.requestTraceHistory(instanceId, request);
  }

  deliverAgentChannelMessage(
    input: AgentChannelLiveDeliveryInput,
  ): AgentChannelLiveDeliveryResult | Promise<AgentChannelLiveDeliveryResult> {
    const channelId = typeof input.channelId === "string" ? input.channelId.trim() : "";
    const liveOutput = this.liveOutput;
    const now = Date.now();
    return this.agentInstance.deliverChannelMessage(
      input,
      liveOutput && channelId
        ? {
            onAttentionDelivery: (entry) => {
              liveOutput.updateAgentAttention(
                {
                  instanceId: entry.instanceId,
                  channelId,
                  ...(entry.actorName ? { actorName: entry.actorName } : {}),
                },
                {
                  blockId: entry.blockId,
                  ...(entry.charOffset !== undefined ? { charOffset: entry.charOffset } : {}),
                  ...(entry.charEnd !== undefined ? { charEnd: entry.charEnd } : {}),
                  verb: "reading",
                  source: entry.source,
                },
                now,
              );
            },
          }
        : undefined,
    );
  }

  /** Records a permission-gated Hub read/write attention cursor update for an Agent Instance. */
  recordAgentAttention(delivery: AgentAttentionDelivery): boolean {
    if (!this.liveOutput) return false;
    const live = this.agentInstance.liveSessions().find((s) => s.run.instanceId === delivery.instanceId);
    if (!live || !isLiveAgentStatus(live.run.instanceStatus)) return false;
    const actorName = live.principal.agentName
      ? `${live.principal.agentName}:${live.run.channelInstanceId || "1"}`
      : delivery.actorName;
    return this.liveOutput.updateAgentAttention(
      {
        instanceId: delivery.instanceId,
        containerKind: delivery.containerKind,
        containerId: delivery.containerId,
        ...(live.run.channelId ? { hostChannelId: live.run.channelId } : {}),
        ...(actorName ? { actorName } : {}),
      },
      {
        blockId: delivery.blockId,
        ...(delivery.charOffset !== undefined ? { charOffset: delivery.charOffset } : {}),
        ...(delivery.charEnd !== undefined ? { charEnd: delivery.charEnd } : {}),
        verb: delivery.verb,
        source: delivery.source,
        ...(delivery.object ? { object: delivery.object } : {}),
      },
    ) !== undefined;
  }

  /** Returns an Agent Instance's last attended Channel block & char offset in this cell, if any. */
  agentChannelAnchor(
    instanceId: string,
    channelId?: string,
  ): ReturnType<ChannelLiveOutput["agentChannelAnchor"]> {
    return this.liveOutput?.agentChannelAnchor(instanceId, channelId);
  }

  deliverHumanChannelMessage(
    input: HumanChannelLiveDeliveryInput,
  ): HumanChannelLiveDeliveryResult {
    const channelId = typeof input.channelId === "string" ? input.channelId.trim() : "";
    if (this.liveOutput && channelId) {
      if (input.deliveryKind === "update" && typeof input.messageId === "string") {
        const editor = input.editedBy && typeof input.editedBy === "object"
          ? input.editedBy as Record<string, unknown>
          : input.from && typeof input.from === "object"
            ? input.from as Record<string, unknown>
            : undefined;
        const editorUserId = editor?.kind === "user" && typeof editor.userId === "string" ? editor.userId.trim() : "";
        if (editorUserId) {
          this.liveOutput.clearHumanLiveBlockDraftForCommit(
            channelId,
            editorUserId,
            { mode: "edit", blockId: input.messageId },
            Date.now(),
            input.recipientUserIds,
          );
        }
      } else if (input.deliveryKind !== "update" && input.from && typeof input.from === "object") {
        const sender = input.from as Record<string, unknown>;
        const senderUserId = sender.kind === "user" && typeof sender.userId === "string" ? sender.userId.trim() : "";
        if (senderUserId) {
          this.liveOutput.clearHumanLiveBlockDraftForCommit(
            channelId,
            senderUserId,
            {
              mode: "insert",
              ...(typeof input.afterMessageId === "string" ? { afterBlockId: input.afterMessageId } : {}),
              ...(typeof input.parentMessageId === "string" ? { underBlockId: input.parentMessageId } : {}),
            },
            Date.now(),
            input.recipientUserIds,
          );
        }
      }
    }
    return this.human.deliverChannelMessage(input);
  }

  /**
   * Deliver a read-only cross-container block view frame (`block_updated` or
   * `block_placement_changed`) to authorized Human sockets ONLY. Structurally
   * never touches Agent Instance sockets, work queues, or `delivery_cursors`.
   */
  deliverHumanBlockViewFrame(
    recipientUserIds: readonly string[],
    frame: import("@xmatrix/protocol").BlockUpdatedDiffFrame | import("@xmatrix/protocol").BlockPlacementChangedDiffFrame,
  ): number {
    let delivered = 0;
    for (const userId of recipientUserIds) {
      if (this.human.deliverToUser(userId, frame)) delivered += 1;
    }
    return delivered;
  }

  deliverHumanObservableEvent(userId: string, event: import("@xmatrix/protocol").ObservabilityEvent): boolean {
    return this.human.deliverToUser(userId, { type: "observable_event", event });
  }

  /**
   * One Agent presence change, already delivered on the publishing cell.
   * Each recipient says which of the shared card, Channel, and immediate
   * frames this cell should hand to that user's sockets.
   */
  deliverChannelAgentPresence(delivery: ChannelAgentPresenceDelivery): number {
    if (this.liveOutput && delivery.records?.length) {
      for (const record of delivery.records) {
        if (!isLiveAgentStatus(record.status)) {
          this.liveOutput.clearAgentByInstanceId(record.id);
        }
      }
    }
    let delivered = 0;
    // An Instance's record, then its activity, ahead of every legacy frame.
    const facts: import("@xmatrix/protocol/connections/human").HumanServerMessage[] = [
      ...(delivery.records?.length ? [{ type: "instance_records" as const, records: delivery.records }] : []),
      ...(delivery.activities?.length ? [{ type: "instance_activity" as const, activities: delivery.activities }] : []),
    ];
    for (const recipient of delivery.recipients) {
      let hit = false;
      for (const frame of facts) if (this.human.deliverToUser(recipient.userId, frame)) hit = true;
      const card = recipient.card && delivery.card
        ? { type: "enhanced_presence" as const, agent: delivery.card }
        : undefined;
      const channel = recipient.channel && delivery.channel
        ? { type: "channel_updated" as const, channel: delivery.channel }
        : undefined;
      if (recipient.digest) {
        if ((card || channel) &&
            this.human.deliverAgentPresence(recipient.userId, delivery.channelId, card, channel)) {
          hit = true;
        }
      } else {
        if (card && this.human.deliverToUser(recipient.userId, card)) hit = true;
        if (channel && this.human.deliverPresenceChannel(recipient.userId, channel)) hit = true;
      }
      if (recipient.immediate.includes("lifecycle") && delivery.lifecycle &&
          this.human.deliverToUser(recipient.userId, delivery.lifecycle)) hit = true;
      if (recipient.immediate.includes("observable") && delivery.observable &&
          this.human.deliverToUser(recipient.userId, delivery.observable)) hit = true;
      if (hit) delivered += 1;
    }
    return delivered;
  }

  /** Restores active live watches and Agent attention loci saved before this cell hibernated. */
  hydrateLiveWatches(now = Date.now()): Promise<void> {
    if (!this.liveOutput) return Promise.resolve();
    const liveIds = new Set(this.agentInstance.liveSessions().map((session) => session.run.instanceId));
    return this.liveOutput.hydrate(now, liveIds);
  }

  /**
   * A watch another cell authorized: that cell read the Channel as the
   * watcher. False when this cell cannot hold it.
   */
  grantChannelLiveWatch(watch: ChannelLiveWatch): boolean {
    return this.liveOutput?.grant(watch) ?? false;
  }

  /** Frames another cell forwarded for one person; each reaches only a socket showing its Channel. */
  deliverInstanceLive(delivery: InstanceLiveDelivery): number {
    return this.human.deliverInstanceLive(delivery.userId, delivery.frames);
  }

  terminateAgentTraceSession(instanceId: string, reason?: string): boolean {
    return this.agentInstance.terminateTraceSession(instanceId, reason);
  }

  deliverAgentTurnRetry(input: Parameters<AgentInstanceRuntimeTransport["deliverTurnRetry"]>[0]): boolean {
    return this.agentInstance.deliverTurnRetry(input);
  }

  deliverSwitchContinuation(input: Parameters<AgentInstanceRuntimeTransport["deliverSwitchContinuation"]>[0]): boolean {
    return this.agentInstance.deliverSwitchContinuation(input);
  }

  deliverAgentInboxWake(input: Parameters<AgentInstanceRuntimeTransport["deliverAgentInboxWake"]>[0]):
    ReturnType<AgentInstanceRuntimeTransport["deliverAgentInboxWake"]> {
    return this.agentInstance.deliverAgentInboxWake(input);
  }

  switchAgentInstanceControl(
    input: Parameters<AgentInstanceRuntimeTransport["switchInstanceControl"]>[0],
  ): ReturnType<AgentInstanceRuntimeTransport["switchInstanceControl"]> {
    return this.agentInstance.switchInstanceControl(input);
  }

  interruptAgentInstanceTurn(
    input: Parameters<AgentInstanceRuntimeTransport["interruptInstanceTurn"]>[0],
  ): ReturnType<AgentInstanceRuntimeTransport["interruptInstanceTurn"]> {
    return this.agentInstance.interruptInstanceTurn(input);
  }

  /**
   * Settle daemon sockets that went silent without closing. The cell calls
   * this on every event it wakes for; `except` is the socket that sent it.
   */
  evictSilentMachineDaemons(except?: WebSocket): number {
    const heartbeatAt = this.context.getWebSocketAutoResponseTimestamp;
    if (!heartbeatAt) return 0;
    return this.machineDaemon.evictSilent((ws) => heartbeatAt.call(this.context, ws), { except });
  }

  /**
   * Whether a daemon here carries a live Run: then its silence must be found
   * without waiting for another event, because the Run's Channel is waiting.
   */
  machineDaemonRunNeedsWatch(): boolean {
    const routes = this.machineDaemon.edgeHeartbeatRoutes();
    if (routes.length === 0) return false;
    for (const session of this.agentInstance.liveSessions()) {
      const route = liveAgentMachineRoute(session);
      if (routes.some((daemon) => sameRouteIdentity(daemon, route))) return true;
    }
    return false;
  }

  claimPendingMachineDaemonCommands(identity: MachineDaemonRouteIdentity) {
    return this.machineDaemon.claimPending(identity);
  }

  deliverPreparedMachineDaemonCommands(
    identity: MachineDaemonRouteIdentity,
    input: { connectionEpoch: number; commands: readonly MachineDaemonServerMessage[] },
  ) {
    return this.machineDaemon.deliverPrepared(identity, input);
  }

  noticeCliRelease(notice: MachineDaemonCliReleaseNotice): Promise<number> {
    return this.machineDaemon.noticeCliRelease(notice);
  }

  checkCliUpdate(identity: MachineDaemonRouteIdentity, requestId: string): Promise<boolean> {
    return this.machineDaemon.checkCliUpdate(identity, requestId);
  }

  notifyHandoffRelay(
    identity: MachineDaemonRouteIdentity,
    signal: { transferId: string; pipePath: string; pipeToken: string },
  ): Promise<boolean> {
    return this.machineDaemon.notifyHandoffRelay(identity, signal);
  }

  standbySlotsForOwner(ownerUserId: string, machineIds?: readonly string[]) {
    return this.machineDaemon.standbySlotsForOwner(ownerUserId, machineIds);
  }

  warmStandby(identity: MachineDaemonRouteIdentity, command: MachineDaemonWarmStandbyCommand): Promise<boolean> {
    return this.machineDaemon.warmStandby(identity, command);
  }

  fetch(request: Request): Response {
    const path = new URL(request.url).pathname;
    const domain = request.method === "GET" ? this.domains.find(entry => entry.path === path) : undefined;
    if (!domain) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return Response.json({ error: "Expected WebSocket upgrade" }, { status: 426 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.context.acceptWebSocket(server);
    this.socketDomains.set(server, domain);
    domain.transport.accept(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<boolean> {
    const domain = this.socketDomains.get(socket);
    if (!domain) return false;
    await domain.transport.handleFrame(socket, message);
    const persist = domain.transport.consumeAttachmentDirty
      ? domain.transport.consumeAttachmentDirty(socket)
      : true;
    if (!persist || !this.socketDomains.has(socket)) return true;
    // The frame may have closed the socket; only a still-owned one persists state.
    const attachment = domain.transport.hibernationAttachment(socket);
    if (attachment !== undefined) socket.serializeAttachment(attachment);
    return true;
  }

  async webSocketClose(
    socket: WebSocket,
    code?: number,
    reason?: string,
    wasClean?: boolean,
  ): Promise<boolean> {
    const domain = this.socketDomains.get(socket);
    if (!domain) return false;
    this.socketDomains.delete(socket);
    await domain.transport.handleClose(socket, code, reason, wasClean);
    return true;
  }

  async webSocketError(socket: WebSocket): Promise<boolean> {
    const handled = await this.webSocketClose(socket, 1011, "Runtime socket error", false);
    if (handled) socket.close(1011, "Runtime socket error");
    return handled;
  }
}

export function isRelayRuntimeProductConnectPath(path: string): boolean {
  return path === RELAY_RUNTIME_HUMAN_CONNECT_PATH ||
    path === RELAY_RUNTIME_AGENT_INSTANCE_CONNECT_PATH ||
    path === RELAY_RUNTIME_MACHINE_DAEMON_CONNECT_PATH;
}

export function isProductHibernationAttachment(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const domain = (value as { domain?: unknown }).domain;
  return domain === "human" || domain === "agent_instance" || domain === "machine_daemon";
}
