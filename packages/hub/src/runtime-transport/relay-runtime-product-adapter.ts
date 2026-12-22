import {
  AgentInstanceRuntimeTransport,
  type AgentChannelLiveDeliveryInput,
  type AgentChannelLiveDeliveryResult,
  type AgentInstancePresenceChangeHandler,
  type AgentInstanceRuntimeSession,
  type AgentInstanceSocketBackend,
} from "./agent-instance-port";
import {
  HumanRuntimeTransport,
  type HumanChannelFocusHandler,
  type HumanChannelLiveDeliveryInput,
  type HumanChannelLiveDeliveryResult,
  type HumanSocketBackend,
} from "./human-port";
import type { RuntimeSocketAdmit } from "./runtime-socket-admission";
import {
  isLiveAgentStatus,
  type AgentRuntimeWaiting,
  type AgentStatus,
  type BlockPlacementChangedDiffFrame,
  type BlockUpdatedDiffFrame,
  type HumanBrowserReadRequestedMessage,
  type ObservabilityEvent,
} from "@xmatrix/protocol";
import type {
  MachineDaemonCliReleaseNotice,
  MachineDaemonServerMessage,
  MachineDaemonWarmStandbyCommand,
} from "@xmatrix/protocol/connections/machine-daemon";
import type {
  HumanChannelCatalogChangedMessage,
  HumanServerMessage,
  HumanTraceAccessServerMessage,
  HumanWorkspaceResourceChangedMessage,
} from "@xmatrix/protocol/connections/human";
import type { HumanProjectionPublishResult } from "../connections/human/registry";
import type { AgentHostTraceReadRequest, AgentHostTraceReadResult } from "../agent-host-trace";
import type { ChannelAgentPresenceDelivery } from "./channel-agent-presence-delivery";
import { ChannelLiveOutput, type ChannelLiveWatch, type LiveWatchStorage } from "./live-output-watches";
import type { InstanceLiveDelivery } from "./live-output-delivery";
import type { AgentAttentionDelivery } from "./agent-attention";
import type { AgentWaitingResolution } from "./working-presence-waiting";
import {
  MachineDaemonRuntimeTransport,
  sameRouteIdentity,
  type MachineDaemonRouteIdentity,
  type MachineDaemonSocketBackend,
} from "./machine-daemon-port";
import {
  liveAgentMachineRoute,
  liveAgentSessionSnapshots,
  type LiveAgentMachineRoute,
  type LiveAgentSessionSelection,
} from "./agent-presence-snapshot";
import {
  RELAY_RUNTIME_AGENT_INSTANCE_CONNECT_PATH,
  RELAY_RUNTIME_HUMAN_CONNECT_PATH,
  RELAY_RUNTIME_MACHINE_DAEMON_CONNECT_PATH,
} from "./relay-runtime-product-paths";
import { agentActorLabel, boundedMapSet, omitUndefined, trimNonEmpty, warnErrorCode } from "./relay-socket-port-shared";

export * from "./relay-runtime-product-paths";

export interface RelayRuntimeProductPortFactory {
  human(): HumanSocketBackend;
  agentInstance(): AgentInstanceSocketBackend;
  machineDaemon(
    terminateInstance?: (instanceId: string) => void,
    quotaChanged?: (route: { ownerUserId: string; machineId: string }) => Promise<void>,
  ): MachineDaemonSocketBackend;
  onChannelCatalogChanged?: (spaceId: string) => void;
  onChannelFocus?: HumanChannelFocusHandler;
  liveOutput?: RelayRuntimeLiveOutputPort;
  onRegistrationQuotaChange?: (input: {
    ownerUserId: string;
    deliver: (userId: string, message: HumanServerMessage) => boolean;
  }) => Promise<void>;
  onAgentPresenceChange?: (input: {
    reason: "connect" | "update" | "disconnect";
    session: Readonly<AgentInstanceRuntimeSession>;
    status?: AgentStatus;
    activity?: string;
    deliver: (userId: string, message: HumanServerMessage) => boolean;
    deliverAgentPresence: (
      userId: string,
      channelId: string,
      card: Extract<HumanServerMessage, { type: "enhanced_presence" }> | undefined,
      channel: Extract<HumanServerMessage, { type: "channel_updated" }> | undefined,
    ) => boolean;
    deliverPresenceChannel: (userId: string, channel: Extract<HumanServerMessage, { type: "channel_updated" }>) => boolean;
    machineReachable?: (session: Readonly<AgentInstanceRuntimeSession>) => boolean;
  }) => void | Promise<void>;
}

export interface RelayRuntimeLiveOutputPort {
  authorizeWatch(input: { userId: string; channelId: string }): Promise<
    { spaceId: string; instanceOwnerUserIds: readonly string[]; canWrite?: boolean } | undefined
  >;
  registerWatch(watch: ChannelLiveWatch, instanceOwnerUserIds: readonly string[]): void;
  inAnotherCell(userId: string): boolean;
  deliverFrame(userId: string, encodedFrame: string): void;
  deliverFramesImmediate?(userId: string, encodedFrames: readonly string[]): void;
  resolveChannelViewers?(channelId: string): Promise<readonly string[]>;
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
  getWebSocketAutoResponseTimestamp?(socket: WebSocket): Date | null;
  storage?: LiveWatchStorage;
  waitUntil?(task: Promise<unknown>): void;
}

/** Explicit dependency-injection factory; production route selection remains outside this module. */
export function createRelayRuntimeProductAdapter(
  context: RelayRuntimeProductDurableObjectContext,
  factory: RelayRuntimeProductPortFactory,
  options: { admit?: RuntimeSocketAdmit } = {},
): RelayRuntimeProductCallbackAdapter {
  let agentInstance!: AgentInstanceRuntimeTransport;
  let machineDaemon!: MachineDaemonRuntimeTransport;
  const restore = { pending: true };
  const machineReachable = (route: LiveAgentMachineRoute) => restore.pending || machineDaemon.isRouteReachable(route);
  const cells = factory.liveOutput;
  const waitUntil = context.waitUntil ? (task: Promise<unknown>) => context.waitUntil!(task) : undefined;

  const liveOutput = new ChannelLiveOutput({
    want: (channelId, forMs) => { agentInstance.wantLiveOutput(channelId, forMs); },
    deliverLocal: (userId, frames) => { human.deliverInstanceLive(userId, frames); },
    ...(context.storage ? { storage: context.storage } : {}),
    ...(waitUntil ? { keepAlive: waitUntil } : {}),
    ...(cells ? {
      remote: {
        holds: (userId) => cells.inAnotherCell(userId),
        deliver: (userId, encodedFrame) => cells.deliverFrame(userId, encodedFrame),
        ...(cells.deliverFramesImmediate ? { deliverImmediate: (userId, frames) => cells.deliverFramesImmediate!(userId, frames) } : {}),
      },
    } : {}),
  });

  const grantAuthorizedWatch = (
    watch: ChannelLiveWatch,
    instanceOwnerUserIds: readonly string[],
    now: number,
    canWrite?: boolean,
    direct?: { send?: (message: HumanServerMessage) => void; skipLocalReplay?: boolean },
  ): void => {
    const localOnly = !cells || instanceOwnerUserIds.every((owner) => !cells.inAnotherCell(owner));
    const skipDeliver = Boolean(direct?.send || direct?.skipLocalReplay) || undefined;
    liveOutput.grant(watch, now, omitUndefined({ authAt: now, localOnly, canWrite, skipDeliver }));
    if (direct?.send && !direct.skipLocalReplay) {
      for (const frame of liveOutput.snapshotFrames(watch.channelId, now)) direct.send(frame);
    }
    cells?.registerWatch(watch, instanceOwnerUserIds);
  };

  const knownChannelViewers = new Map<string, readonly string[]>();
  const resolveViewers = async (channelId: string): Promise<readonly string[] | undefined> => {
    if (!cells?.resolveChannelViewers) return undefined;
    try {
      const viewers = await cells.resolveChannelViewers(channelId);
      boundedMapSet(knownChannelViewers, channelId, viewers, 256);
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

  const tryRenewLocalWatch = (userId: string, channelId: string, now: number, skipDeliver: boolean): boolean => {
    const localRenewal = liveOutput.canRenewLocally(channelId, userId, now);
    if (!localRenewal) return false;
    liveOutput.grant(
      { channelId, spaceId: localRenewal.spaceId, userId },
      now,
      omitUndefined({ authAt: localRenewal.authAt, localOnly: true, skipDeliver: skipDeliver || undefined }),
    );
    return true;
  };

  const human = new HumanRuntimeTransport(factory.human(), {
    ...(options.admit ? { admit: options.admit } : {}),
    ...(factory.onChannelFocus ? { onChannelFocus: factory.onChannelFocus } : {}),
    ...(cells ? {
      onFastFocusReplay: ({ userId, channelId, send }) => {
        const now = Date.now();
        if (!tryRenewLocalWatch(userId, channelId, now, true)) return false;
        for (const frame of liveOutput.snapshotFrames(channelId, now)) send(frame);
        return true;
      },
      onFocusLiveWatch: ({ userId, channelId, spaceId, instanceOwnerUserIds, canWrite, send, skipLocalReplay }) => {
        grantAuthorizedWatch(
          { channelId, spaceId, userId },
          instanceOwnerUserIds,
          Date.now(),
          canWrite,
          omitUndefined({ send, skipLocalReplay: skipLocalReplay || undefined }),
        );
      },
      onChannelLiveWatch: async ({ userId, channelId }) => {
        const now = Date.now();
        if (tryRenewLocalWatch(userId, channelId, now, false)) return true;
        const read = await cells.authorizeWatch({ userId, channelId });
        if (!read) return false;
        grantAuthorizedWatch({ channelId, spaceId: read.spaceId, userId }, read.instanceOwnerUserIds, now, read.canWrite);
        return true;
      },
      onHumanWorkingPresence: async ({ userId, userName, channelId, presence }) => {
        const now = Date.now();
        if (!(await ensureHumanWatch(userId, channelId, now))) return false;
        liveOutput.updateHumanPresence(omitUndefined({ userId, userName, channelId }), presence, now, await resolveViewers(channelId));
        return true;
      },
      onHumanLiveBlockDraft: async ({ userId, userName, channelId, draft }) => {
        const now = Date.now();
        if (!(await ensureHumanWatch(userId, channelId, now))) return "not_found";
        if (!liveOutput.canWrite(channelId, userId, now)) return "forbidden";
        liveOutput.updateHumanLiveBlockDraft(omitUndefined({ userId, userName, channelId }), draft, now, await resolveViewers(channelId));
        return "ok";
      },
      onHumanDisconnected: (userId) => {
        liveOutput.clearHumanLiveBlockDrafts(userId, Date.now(), (channelId) => knownChannelViewers.get(channelId));
      },
    } : {}),
  });

  const agentPresenceChange: AgentInstancePresenceChangeHandler = async (input) => {
    const { reason, session, status, previousStatus } = input;
    const { instanceId, channelId } = session.run;
    const actorName = agentActorLabel(session.principal.agentName, session.run.channelInstanceId);
    const activeMessageId = session.presentation?.runtimeState?.activeMessageId;
    const waiting = session.presentation?.runtimeState?.waiting;

    if (reason === "disconnect" || status === "offline") {
      liveOutput.clearAgentByInstanceId(instanceId);
    } else if (waiting) {
      const trace = liveOutput.agentTrace(instanceId);
      const fallbackBlockId = (trace?.containerKind === "channel" && trace.containerId === channelId ? trace.blockId : undefined)
        ?? activeMessageId;
      const resolved = await cells?.resolveAgentWaiting?.(omitUndefined({
        spaceId: session.principal.spaceId, channelId, runId: session.run.runId,
        agentId: session.principal.agentId, instanceId, waiting, activeMessageId: fallbackBlockId,
      })).catch((error: unknown) => {
        warnErrorCode("Could not resolve structured waitingOn for working presence", error);
        return undefined;
      });
      if (session.presentation?.runtimeState?.waiting === waiting) {
        liveOutput.updateAgentWaiting({ instanceId, channelId, actorName }, waiting, omitUndefined({
          blockId: resolved?.blockId ?? fallbackBlockId, waitingOn: resolved?.waitingOn, object: resolved?.object,
        }));
      }
    } else if (status === "idle") {
      const currentVerb = liveOutput.agentAttentionVerb(instanceId);
      if (previousStatus === "busy" || (currentVerb !== undefined && currentVerb !== "reading" && currentVerb !== "idle")) {
        liveOutput.clearAgent(instanceId, channelId, Date.now(), { preserveRestingTrace: true });
      } else if (currentVerb === undefined && activeMessageId) {
        liveOutput.seedAgentResting({ instanceId, channelId, actorName, blockId: activeMessageId });
      }
    } else if ((reason === "connect" || status === "online") && activeMessageId) {
      liveOutput.seedAgentResting({ instanceId, channelId, actorName, blockId: activeMessageId });
    }

    if (factory.onAgentPresenceChange) {
      await factory.onAgentPresenceChange({
        ...input,
        deliver: (userId, message) => human.deliverToUser(userId, message),
        deliverAgentPresence: (userId, chId, card, channel) => human.deliverAgentPresence(userId, chId, card, channel),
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
      frame: (session, message) => liveOutput.frame(omitUndefined({
        instanceId: session.run.instanceId,
        channelId: session.run.channelId,
        actorName: agentActorLabel(session.principal.agentName, session.run.channelInstanceId),
        activeMessageId: session.presentation?.runtimeState?.activeMessageId,
        preserveWaiting: session.presentation?.runtimeState?.waiting ? true : undefined,
      }), message),
      wantedForMs: (channelId) => liveOutput.wantedForMs(channelId),
      clearAgent: (instanceId, channelId) => liveOutput.clearAgent(instanceId, channelId, Date.now(), { preserveRestingTrace: true }),
    },
    waitUntil,
  );

  const stopInstanceSession = (instanceId: string, reason: string) => {
    liveOutput.clearAgentByInstanceId(instanceId);
    agentInstance.terminateTraceSession(instanceId, reason);
  };

  machineDaemon = new MachineDaemonRuntimeTransport(
    factory.machineDaemon(
      (instanceId) => stopInstanceSession(instanceId, "Agent run ended on its authenticated host"),
      async (route) => {
        await factory.onRegistrationQuotaChange?.({
          ownerUserId: route.ownerUserId,
          deliver: (userId, message) => human.deliverToUser(userId, message),
        });
      },
    ),
    (instanceId) => stopInstanceSession(instanceId, "Stopped by Machine Daemon"),
    (route) => restore.pending
      ? undefined
      : agentInstance.reprojectMachine((session) => sameRouteIdentity(liveAgentMachineRoute(session), route)),
    options.admit,
    waitUntil,
  );

  const adapter = new RelayRuntimeProductCallbackAdapter(
    context,
    human,
    agentInstance,
    machineDaemon,
    (spaceId) => {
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

/** Durable Object callback adapter routing RelayRuntime paths and WebSocket callbacks across the three product socket domains. */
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
      if (!isProductHibernationAttachment(attachment)) continue;
      if (!this.rehydrate(socket, attachment)) socket.close(1008, "Invalid product hibernation attachment");
    }
  }

  private rehydrate(socket: WebSocket, attachment: unknown): boolean {
    for (const domain of this.domains) {
      if (!domain.transport.rehydrate(socket, attachment)) continue;
      if (domain.transport.session(socket)) this.socketDomains.set(socket, domain);
      return true;
    }
    return false;
  }

  owns(socket: WebSocket): boolean { return this.socketDomains.has(socket); }
  liveHumanSessions() { return this.human.liveSessions(); }
  requestHumanBrowserRead(userId: string, message: HumanBrowserReadRequestedMessage): boolean { return this.human.deliverToUser(userId, message); }
  socketKind(socket: WebSocket): ProductSocketKind | "other" { return this.socketDomains.get(socket)?.kind ?? "other"; }
  machineDaemonRouteClientVersion(route: MachineDaemonRouteIdentity): string | null { return this.machineDaemon.liveRouteClientVersion(route); }
  liveAgentSessions(selection?: LiveAgentSessionSelection) {
    return liveAgentSessionSnapshots(this.agentInstance.liveSessions(), selection, (route) => this.machineDaemon.isRouteReachable(route));
  }
  publishHumanTraceAccess(message: HumanTraceAccessServerMessage): HumanProjectionPublishResult { return this.human.publishTraceAccess(message); }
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
  requestAgentTraceHistory(instanceId: string, request: AgentHostTraceReadRequest): Promise<AgentHostTraceReadResult> {
    return this.agentInstance.requestTraceHistory(instanceId, request);
  }

  deliverAgentChannelMessage(
    input: AgentChannelLiveDeliveryInput,
  ): AgentChannelLiveDeliveryResult | Promise<AgentChannelLiveDeliveryResult> {
    const channelId = trimNonEmpty(input.channelId);
    const liveOutput = this.liveOutput;
    const now = Date.now();
    return this.agentInstance.deliverChannelMessage(
      input,
      liveOutput && channelId
        ? {
            onAttentionDelivery: (entry) => {
              liveOutput.updateAgentAttention(
                omitUndefined({ instanceId: entry.instanceId, channelId, actorName: entry.actorName }),
                omitUndefined({
                  blockId: entry.blockId, charOffset: entry.charOffset, charEnd: entry.charEnd,
                  verb: "reading" as const, source: entry.source,
                }),
                now,
              );
            },
          }
        : undefined,
    );
  }

  recordAgentAttention(delivery: AgentAttentionDelivery): boolean {
    if (!this.liveOutput) return false;
    const live = this.agentInstance.liveSessions().find((s) => s.run.instanceId === delivery.instanceId);
    if (!live || !isLiveAgentStatus(live.run.instanceStatus)) return false;
    return this.liveOutput.updateAgentAttention(
      omitUndefined({
        instanceId: delivery.instanceId,
        containerKind: delivery.containerKind,
        containerId: delivery.containerId,
        hostChannelId: live.run.channelId || undefined,
        actorName: agentActorLabel(live.principal.agentName, live.run.channelInstanceId) ?? delivery.actorName,
      }),
      omitUndefined({
        blockId: delivery.blockId, charOffset: delivery.charOffset, charEnd: delivery.charEnd,
        verb: delivery.verb, source: delivery.source, object: delivery.object || undefined,
      }),
    ) !== undefined;
  }

  agentChannelAnchor(instanceId: string, channelId?: string): ReturnType<ChannelLiveOutput["agentChannelAnchor"]> {
    return this.liveOutput?.agentChannelAnchor(instanceId, channelId);
  }

  deliverHumanChannelMessage(input: HumanChannelLiveDeliveryInput): HumanChannelLiveDeliveryResult {
    const channelId = trimNonEmpty(input.channelId);
    if (this.liveOutput && channelId) {
      const rawActor = input.deliveryKind === "update" ? (input.editedBy ?? input.from) : input.from;
      const actor = rawActor && typeof rawActor === "object" ? (rawActor as Record<string, unknown>) : undefined;
      const actorUserId = actor?.kind === "user" ? trimNonEmpty(actor.userId) : undefined;
      if (actorUserId) {
        const target = input.deliveryKind === "update"
          ? (typeof input.messageId === "string" ? { mode: "edit" as const, blockId: input.messageId } : undefined)
          : omitUndefined({
              mode: "insert" as const,
              afterBlockId: typeof input.afterMessageId === "string" ? input.afterMessageId : undefined,
              underBlockId: typeof input.parentMessageId === "string" ? input.parentMessageId : undefined,
            });
        if (target) {
          this.liveOutput.clearHumanLiveBlockDraftForCommit(channelId, actorUserId, target, Date.now(), input.recipientUserIds);
        }
      }
    }
    return this.human.deliverChannelMessage(input);
  }

  deliverHumanBlockViewFrame(
    recipientUserIds: readonly string[],
    frame: BlockUpdatedDiffFrame | BlockPlacementChangedDiffFrame,
  ): number {
    let delivered = 0;
    for (const userId of recipientUserIds) {
      if (this.human.deliverToUser(userId, frame)) delivered += 1;
    }
    return delivered;
  }

  deliverHumanObservableEvent(userId: string, event: ObservabilityEvent): boolean {
    return this.human.deliverToUser(userId, { type: "observable_event", event });
  }

  deliverChannelAgentPresence(delivery: ChannelAgentPresenceDelivery): number {
    if (this.liveOutput && delivery.records?.length) {
      for (const record of delivery.records) {
        if (!isLiveAgentStatus(record.status)) this.liveOutput.clearAgentByInstanceId(record.id);
      }
    }
    let delivered = 0;
    const facts: HumanServerMessage[] = [
      ...(delivery.records?.length ? [{ type: "instance_records" as const, records: delivery.records }] : []),
      ...(delivery.activities?.length ? [{ type: "instance_activity" as const, activities: delivery.activities }] : []),
    ];
    for (const recipient of delivery.recipients) {
      let hit = false;
      for (const frame of facts) if (this.human.deliverToUser(recipient.userId, frame)) hit = true;
      const card = recipient.card && delivery.card ? { type: "enhanced_presence" as const, agent: delivery.card } : undefined;
      const channel = recipient.channel && delivery.channel ? { type: "channel_updated" as const, channel: delivery.channel } : undefined;
      if (recipient.digest) {
        if ((card || channel) && this.human.deliverAgentPresence(recipient.userId, delivery.channelId, card, channel)) hit = true;
      } else {
        if (card && this.human.deliverToUser(recipient.userId, card)) hit = true;
        if (channel && this.human.deliverPresenceChannel(recipient.userId, channel)) hit = true;
      }
      if (recipient.immediate.includes("lifecycle") && delivery.lifecycle && this.human.deliverToUser(recipient.userId, delivery.lifecycle)) hit = true;
      if (recipient.immediate.includes("observable") && delivery.observable && this.human.deliverToUser(recipient.userId, delivery.observable)) hit = true;
      if (hit) delivered += 1;
    }
    return delivered;
  }

  hydrateLiveWatches(now = Date.now()): Promise<void> {
    if (!this.liveOutput) return Promise.resolve();
    return this.liveOutput.hydrate(now, new Set(this.agentInstance.liveSessions().map((s) => s.run.instanceId)));
  }

  grantChannelLiveWatch(watch: ChannelLiveWatch): boolean { return this.liveOutput?.grant(watch) ?? false; }
  deliverInstanceLive(delivery: InstanceLiveDelivery): number { return this.human.deliverInstanceLive(delivery.userId, delivery.frames); }
  terminateAgentTraceSession(instanceId: string, reason?: string): boolean { return this.agentInstance.terminateTraceSession(instanceId, reason); }
  deliverAgentTurnRetry(input: Parameters<AgentInstanceRuntimeTransport["deliverTurnRetry"]>[0]): boolean { return this.agentInstance.deliverTurnRetry(input); }
  deliverSwitchContinuation(input: Parameters<AgentInstanceRuntimeTransport["deliverSwitchContinuation"]>[0]): boolean {
    return this.agentInstance.deliverSwitchContinuation(input);
  }
  deliverAgentInboxWake(input: Parameters<AgentInstanceRuntimeTransport["deliverAgentInboxWake"]>[0]) {
    return this.agentInstance.deliverAgentInboxWake(input);
  }
  switchAgentInstanceControl(input: Parameters<AgentInstanceRuntimeTransport["switchInstanceControl"]>[0]) {
    return this.agentInstance.switchInstanceControl(input);
  }
  interruptAgentInstanceTurn(input: Parameters<AgentInstanceRuntimeTransport["interruptInstanceTurn"]>[0]) {
    return this.agentInstance.interruptInstanceTurn(input);
  }

  evictSilentMachineDaemons(except?: WebSocket): number {
    const heartbeatAt = this.context.getWebSocketAutoResponseTimestamp;
    return heartbeatAt ? this.machineDaemon.evictSilent((ws) => heartbeatAt.call(this.context, ws), { except }) : 0;
  }

  drainSilentMachineDaemonEvictions(): Promise<void> { return this.machineDaemon.drainPendingEvictions(); }

  machineDaemonRunNeedsWatch(): boolean {
    const routes = this.machineDaemon.edgeHeartbeatRoutes();
    if (routes.length === 0) return false;
    return this.agentInstance.liveSessions().some((session) => {
      const route = liveAgentMachineRoute(session);
      return routes.some((daemon) => sameRouteIdentity(daemon, route));
    });
  }

  claimPendingMachineDaemonCommands(identity: MachineDaemonRouteIdentity) { return this.machineDaemon.claimPending(identity); }
  deliverPreparedMachineDaemonCommands(
    identity: MachineDaemonRouteIdentity,
    input: { connectionEpoch: number; commands: readonly MachineDaemonServerMessage[] },
  ) {
    return this.machineDaemon.deliverPrepared(identity, input);
  }
  noticeCliRelease(notice: MachineDaemonCliReleaseNotice): Promise<number> { return this.machineDaemon.noticeCliRelease(notice); }
  checkCliUpdate(identity: MachineDaemonRouteIdentity, requestId: string): Promise<boolean> { return this.machineDaemon.checkCliUpdate(identity, requestId); }
  notifyHandoffRelay(
    identity: MachineDaemonRouteIdentity,
    signal: { transferId: string; pipePath: string; pipeToken: string },
  ): Promise<boolean> {
    return this.machineDaemon.notifyHandoffRelay(identity, signal);
  }
  standbySlotsForOwner(ownerUserId: string, machineIds?: readonly string[]) { return this.machineDaemon.standbySlotsForOwner(ownerUserId, machineIds); }
  warmStandby(identity: MachineDaemonRouteIdentity, command: MachineDaemonWarmStandbyCommand): Promise<boolean> {
    return this.machineDaemon.warmStandby(identity, command);
  }

  fetch(request: Request): Response {
    const path = new URL(request.url).pathname;
    const domain = request.method === "GET" ? this.domains.find((entry) => entry.path === path) : undefined;
    if (!domain) return Response.json({ error: "Not found" }, { status: 404 });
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
    const persist = domain.transport.consumeAttachmentDirty ? domain.transport.consumeAttachmentDirty(socket) : true;
    if (!persist || !this.socketDomains.has(socket)) return true;
    const attachment = domain.transport.hibernationAttachment(socket);
    if (attachment !== undefined) socket.serializeAttachment(attachment);
    return true;
  }

  async webSocketClose(socket: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<boolean> {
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
