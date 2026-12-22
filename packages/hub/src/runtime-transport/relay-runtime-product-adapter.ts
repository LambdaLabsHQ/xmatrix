import {
  AgentInstanceRuntimeTransport, type AgentChannelLiveDeliveryInput, type AgentChannelLiveDeliveryResult,
  type AgentInstancePresenceChangeHandler, type AgentInstanceRuntimeSession, type AgentInstanceSocketBackend,
} from "./agent-instance-port";
import {
  HumanRuntimeTransport, type HumanChannelFocusHandler, type HumanChannelLiveDeliveryInput,
  type HumanChannelLiveDeliveryResult, type HumanSocketBackend,
} from "./human-port";
import type { RuntimeSocketAdmit } from "./runtime-socket-admission";
import { isLiveAgentStatus, type AgentRuntimeWaiting, type AgentStatus } from "@xmatrix/protocol";
import type { MachineDaemonCliReleaseNotice, MachineDaemonServerMessage, MachineDaemonWarmStandbyCommand } from "@xmatrix/protocol/connections/machine-daemon";
import {
  buildClientNetworkSampleEventJson, extractOfflineInstanceRecordIdsMbt, formatAgentActorNameMbt,
  isProductHibernationAttachmentDomainMbt, isRelayRuntimeProductConnectPathMbt,
  planAgentPresenceLiveOutputActionMbt, planChannelAgentPresenceDeliveryJson,
  planHumanCommitDraftClearJson, planProductFetchRouteMbt, planRecordAgentAttentionJson,
  planWatchGrantFlagsMbt,
} from "#mbt/runtime_transport_tail";
import type { ChannelAgentPresenceDelivery } from "./channel-agent-presence-delivery";
import { ChannelLiveOutput, type ChannelLiveWatch, type LiveWatchStorage } from "./live-output-watches";
import type { InstanceLiveDelivery } from "./live-output-delivery";
import type { AgentAttentionDelivery } from "./agent-attention";
import type { AgentWaitingResolution } from "./working-presence-waiting";
import { MachineDaemonRuntimeTransport, sameRouteIdentity, type MachineDaemonRouteIdentity, type MachineDaemonSocketBackend } from "./machine-daemon-port";
import type { HumanChannelCatalogChangedMessage, HumanServerMessage, HumanTraceAccessServerMessage, HumanWorkspaceResourceChangedMessage } from "@xmatrix/protocol/connections/human";
import type { HumanProjectionPublishResult } from "../connections/human/registry";
import type { AgentHostTraceReadRequest, AgentHostTraceReadResult } from "../agent-host-trace";
import { liveAgentMachineRoute, liveAgentSessionSnapshots, type LiveAgentMachineRoute, type LiveAgentSessionSelection } from "./agent-presence-snapshot";
import { RELAY_RUNTIME_AGENT_INSTANCE_CONNECT_PATH, RELAY_RUNTIME_HUMAN_CONNECT_PATH, RELAY_RUNTIME_MACHINE_DAEMON_CONNECT_PATH } from "./relay-runtime-product-paths";
import { shieldJson, unshieldValue } from "../mbt-json";
export * from "./relay-runtime-product-paths";

export interface RelayRuntimeProductPortFactory {
  human(): HumanSocketBackend;
  agentInstance(): AgentInstanceSocketBackend;
  machineDaemon(terminateInstance?: (instanceId: string) => void, quotaChanged?: (route: { ownerUserId: string; machineId: string }) => Promise<void>): MachineDaemonSocketBackend;
  onChannelCatalogChanged?: (spaceId: string) => void;
  onChannelFocus?: HumanChannelFocusHandler;
  liveOutput?: RelayRuntimeLiveOutputPort;
  onRegistrationQuotaChange?: (input: { ownerUserId: string; deliver: (userId: string, message: HumanServerMessage) => boolean }) => Promise<void>;
  onAgentPresenceChange?: (input: {
    reason: "connect" | "update" | "disconnect"; session: Readonly<AgentInstanceRuntimeSession>; status?: AgentStatus; activity?: string;
    deliver: (userId: string, message: HumanServerMessage) => boolean;
    deliverAgentPresence: (userId: string, channelId: string, card: Extract<HumanServerMessage, { type: "enhanced_presence" }> | undefined, channel: Extract<HumanServerMessage, { type: "channel_updated" }> | undefined) => boolean;
    deliverPresenceChannel: (userId: string, channel: Extract<HumanServerMessage, { type: "channel_updated" }>) => boolean;
    machineReachable?: (session: Readonly<AgentInstanceRuntimeSession>) => boolean;
  }) => void | Promise<void>;
}

export interface RelayRuntimeLiveOutputPort {
  authorizeWatch(input: { userId: string; channelId: string }): Promise<{ spaceId: string; instanceOwnerUserIds: readonly string[]; canWrite?: boolean } | undefined>;
  registerWatch(watch: ChannelLiveWatch, instanceOwnerUserIds: readonly string[]): void;
  inAnotherCell(userId: string): boolean;
  deliverFrame(userId: string, encodedFrame: string): void;
  deliverFramesImmediate?(userId: string, encodedFrames: readonly string[]): void;
  resolveChannelViewers?(channelId: string): Promise<readonly string[]>;
  resolveAgentWaiting?(input: { spaceId: string; channelId: string; runId: string; agentId: string; instanceId: string; waiting: AgentRuntimeWaiting; activeMessageId?: string }): Promise<AgentWaitingResolution | undefined>;
}

export interface RelayRuntimeProductDurableObjectContext {
  acceptWebSocket(socket: WebSocket): void;
  getWebSockets(): WebSocket[];
  getWebSocketAutoResponseTimestamp?(socket: WebSocket): Date | null;
  storage?: LiveWatchStorage;
  waitUntil?(task: Promise<unknown>): void;
}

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
  const liveOutput = new ChannelLiveOutput({
    want: (channelId, forMs) => { agentInstance.wantLiveOutput(channelId, forMs); },
    deliverLocal: (userId, frames) => { human.deliverInstanceLive(userId, frames); },
    ...(context.storage ? { storage: context.storage } : {}),
    ...(context.waitUntil ? { keepAlive: (t) => context.waitUntil!(t) } : {}),
    ...(cells ? {
      remote: {
        holds: (u) => cells.inAnotherCell(u),
        deliver: (u, f) => cells.deliverFrame(u, f),
        ...(cells.deliverFramesImmediate ? { deliverImmediate: (u: string, fs: readonly string[]) => cells.deliverFramesImmediate!(u, fs) } : {}),
      },
    } : {}),
  });
  const grantAuthorizedWatch = (
    watch: ChannelLiveWatch, instanceOwnerUserIds: readonly string[], now: number, canWrite?: boolean,
    direct?: { send?: (m: HumanServerMessage) => void; skipLocalReplay?: boolean },
  ): void => {
    const [localOnly, skipDeliver, shouldDirectReplay] = planWatchGrantFlagsMbt(
      Boolean(cells), !cells || instanceOwnerUserIds.every((o) => !cells.inAnotherCell(o)), Boolean(direct?.send), Boolean(direct?.skipLocalReplay),
    );
    liveOutput.grant(watch, now, { authAt: now, localOnly, ...(canWrite !== undefined ? { canWrite } : {}), ...(skipDeliver ? { skipDeliver: true } : {}) });
    if (shouldDirectReplay && direct?.send) for (const frame of liveOutput.snapshotFrames(watch.channelId, now)) direct.send(frame);
    cells?.registerWatch(watch, instanceOwnerUserIds);
  };
  const knownChannelViewers = new Map<string, readonly string[]>();
  const resolveViewers = async (channelId: string): Promise<readonly string[] | undefined> => {
    if (!cells?.resolveChannelViewers) return undefined;
    try {
      const viewers = await cells.resolveChannelViewers(channelId);
      if (knownChannelViewers.size >= 256 && !knownChannelViewers.has(channelId)) knownChannelViewers.delete(knownChannelViewers.keys().next().value!);
      knownChannelViewers.set(channelId, viewers);
      return viewers;
    } catch { return knownChannelViewers.get(channelId); }
  };
  const ensureHumanWatch = async (userId: string, channelId: string, now: number): Promise<boolean> => {
    if (liveOutput.hasWatch(channelId, userId, now)) return true;
    const read = await cells!.authorizeWatch({ userId, channelId });
    if (!read) return false;
    grantAuthorizedWatch({ channelId, spaceId: read.spaceId, userId }, read.instanceOwnerUserIds, now, read.canWrite);
    return true;
  };
  const human = new HumanRuntimeTransport(factory.human(), {
    ...(options.admit ? { admit: options.admit } : {}),
    ...(factory.onChannelFocus ? { onChannelFocus: factory.onChannelFocus } : {}),
    ...(cells ? {
      onFastFocusReplay: ({ userId, channelId, send }) => {
        const now = Date.now();
        const localRenewal = liveOutput.canRenewLocally(channelId, userId, now);
        if (!localRenewal) return false;
        liveOutput.grant({ channelId, spaceId: localRenewal.spaceId, userId }, now, { authAt: localRenewal.authAt, localOnly: true, skipDeliver: true });
        for (const frame of liveOutput.snapshotFrames(channelId, now)) send(frame);
        return true;
      },
      onFocusLiveWatch: ({ userId, channelId, spaceId, instanceOwnerUserIds, canWrite, send, skipLocalReplay }) => {
        grantAuthorizedWatch({ channelId, spaceId, userId }, instanceOwnerUserIds, Date.now(), canWrite, { ...(send ? { send } : {}), ...(skipLocalReplay ? { skipLocalReplay: true } : {}) });
      },
      onChannelLiveWatch: async ({ userId, channelId }) => {
        const now = Date.now();
        const localRenewal = liveOutput.canRenewLocally(channelId, userId, now);
        if (localRenewal) { liveOutput.grant({ channelId, spaceId: localRenewal.spaceId, userId }, now, { authAt: localRenewal.authAt, localOnly: true }); return true; }
        const read = await cells.authorizeWatch({ userId, channelId });
        if (!read) return false;
        grantAuthorizedWatch({ channelId, spaceId: read.spaceId, userId }, read.instanceOwnerUserIds, now, read.canWrite);
        return true;
      },
      onHumanWorkingPresence: async ({ userId, userName, channelId, presence }) => {
        const now = Date.now();
        if (!(await ensureHumanWatch(userId, channelId, now))) return false;
        liveOutput.updateHumanPresence({ userId, ...(userName ? { userName } : {}), channelId }, presence, now, await resolveViewers(channelId));
        return true;
      },
      onHumanLiveBlockDraft: async ({ userId, userName, channelId, draft }) => {
        const now = Date.now();
        if (!(await ensureHumanWatch(userId, channelId, now))) return "not_found";
        if (!liveOutput.canWrite(channelId, userId, now)) return "forbidden";
        liveOutput.updateHumanLiveBlockDraft({ userId, ...(userName ? { userName } : {}), channelId }, draft, now, await resolveViewers(channelId));
        return "ok";
      },
      onHumanDisconnected: (userId) => { liveOutput.clearHumanLiveBlockDrafts(userId, Date.now(), (ch) => knownChannelViewers.get(ch)); },
    } : {}),
  });

  const agentActorName = (s: Readonly<{ principal: { agentName: string }; run: { channelInstanceId?: string } }>) =>
    formatAgentActorNameMbt(s.principal.agentName, s.run.channelInstanceId ?? "") || undefined;

  const agentPresenceChange: AgentInstancePresenceChangeHandler = async (input) => {
    const { reason, session, status, previousStatus } = input;
    const instanceId = session.run.instanceId;
    const channelId = session.run.channelId;
    const waiting = session.presentation?.runtimeState?.waiting;
    const activeMessageId = session.presentation?.runtimeState?.activeMessageId;
    const currentVerb = liveOutput.agentAttentionVerb(instanceId);
    const action = planAgentPresenceLiveOutputActionMbt(
      reason, status ?? "", previousStatus ?? "", Boolean(waiting), currentVerb !== undefined, currentVerb ?? "", Boolean(activeMessageId),
    );
    if (action === "clear_by_instance") liveOutput.clearAgentByInstanceId(instanceId);
    else if (action === "resolve_waiting" && waiting) {
      const trace = liveOutput.agentTrace(instanceId);
      const fallbackBlockId = (trace?.containerKind === "channel" && trace.containerId === channelId ? trace.blockId : undefined) ?? activeMessageId;
      let resolved: AgentWaitingResolution | undefined;
      try {
        resolved = await cells?.resolveAgentWaiting?.({
          spaceId: session.principal.spaceId, channelId, runId: session.run.runId, agentId: session.principal.agentId,
          instanceId, waiting, ...(fallbackBlockId ? { activeMessageId: fallbackBlockId } : {}),
        });
      } catch (error) { console.warn("Could not resolve structured waitingOn for working presence", { errorCode: error instanceof Error ? error.name : "unknown" }); }
      if (session.presentation?.runtimeState?.waiting === waiting) {
        const blockId = resolved?.blockId ?? fallbackBlockId;
        liveOutput.updateAgentWaiting({ instanceId, channelId, actorName: agentActorName(session) }, waiting, {
          ...(blockId ? { blockId } : {}), ...(resolved?.waitingOn ? { waitingOn: resolved.waitingOn } : {}), ...(resolved?.object ? { object: resolved.object } : {}),
        });
      }
    } else if (action === "clear_resting") liveOutput.clearAgent(instanceId, channelId, Date.now(), { preserveRestingTrace: true });
    else if (action === "seed_resting" && activeMessageId) liveOutput.seedAgentResting({ instanceId, channelId, actorName: agentActorName(session), blockId: activeMessageId });
    if (factory.onAgentPresenceChange) {
      await factory.onAgentPresenceChange({
        ...input,
        deliver: (u, m) => human.deliverToUser(u, m),
        deliverAgentPresence: (u, ch, card, channel) => human.deliverAgentPresence(u, ch, card, channel),
        deliverPresenceChannel: (u, channel) => human.deliverPresenceChannel(u, channel),
        machineReachable: (live) => machineReachable(liveAgentMachineRoute(live)),
      });
    }
  };

  const agentBackend = factory.agentInstance();
  agentBackend.observeMachineReachability?.((session) => machineReachable(liveAgentMachineRoute(session)));
  agentBackend.observeBlockStatePublisher?.((f) => liveOutput.publishBlockState(f), (ch, b) => liveOutput.forgetBlockState(ch, b));
  agentInstance = new AgentInstanceRuntimeTransport(
    agentBackend, undefined, agentPresenceChange,
    async ({ session, message }) => {
      const mEnc = shieldJson(message);
      human.deliverToUser(session.principal.ownerUserId, unshieldValue(JSON.parse(buildClientNetworkSampleEventJson(
        session.principal.ownerUserId, session.principal.agentId, session.principal.agentName,
        session.run.instanceId, mEnc.json, crypto.randomUUID(), new Date().toISOString(),
      )) as HumanServerMessage, mEnc.shielded));
    },
    options.admit,
    {
      frame: (session, message) => liveOutput.frame({
        instanceId: session.run.instanceId, channelId: session.run.channelId, actorName: agentActorName(session),
        ...(session.presentation?.runtimeState?.activeMessageId ? { activeMessageId: session.presentation.runtimeState.activeMessageId } : {}),
        ...(session.presentation?.runtimeState?.waiting ? { preserveWaiting: true } : {}),
      }, message),
      wantedForMs: (ch) => liveOutput.wantedForMs(ch),
      clearAgent: (id, ch) => liveOutput.clearAgent(id, ch, Date.now(), { preserveRestingTrace: true }),
    },
    context.waitUntil ? (t) => context.waitUntil!(t) : undefined,
  );
  machineDaemon = new MachineDaemonRuntimeTransport(
    factory.machineDaemon(
      (id) => { liveOutput.clearAgentByInstanceId(id); agentInstance.terminateTraceSession(id, "Agent run ended on its authenticated host"); },
      async (route) => { await factory.onRegistrationQuotaChange?.({ ownerUserId: route.ownerUserId, deliver: (u, m) => human.deliverToUser(u, m) }); },
    ),
    (id) => { liveOutput.clearAgentByInstanceId(id); agentInstance.terminateTraceSession(id, "Stopped by Machine Daemon"); },
    (route) => restore.pending ? undefined : agentInstance.reprojectMachine((s) => sameRouteIdentity(liveAgentMachineRoute(s), route)),
    options.admit,
    context.waitUntil ? (t) => context.waitUntil!(t) : undefined,
  );
  const adapter = new RelayRuntimeProductCallbackAdapter(
    context, human, agentInstance, machineDaemon,
    (spaceId) => { liveOutput.forgetSpace(spaceId); factory.onChannelCatalogChanged?.(spaceId); }, liveOutput,
  );
  restore.pending = false;
  return adapter;
}

type ProductSocketKind = "human" | "agent" | "daemon";
interface ProductSocketDomain {
  readonly kind: ProductSocketKind; readonly path: string;
  readonly transport: {
    rehydrate(s: WebSocket, a: unknown): boolean; session(s: WebSocket): unknown; accept(s: WebSocket): void;
    handleFrame(s: WebSocket, m: string | ArrayBuffer): Promise<void>;
    handleClose(s: WebSocket, code?: number, reason?: string, wasClean?: boolean): Promise<void>;
    hibernationAttachment(s: WebSocket): unknown; consumeAttachmentDirty?: (s: WebSocket) => boolean;
  };
}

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
  requestHumanBrowserRead(userId: string, message: import("@xmatrix/protocol").HumanBrowserReadRequestedMessage): boolean { return this.human.deliverToUser(userId, message); }
  socketKind(socket: WebSocket): ProductSocketKind | "other" { return this.socketDomains.get(socket)?.kind ?? "other"; }
  machineDaemonRouteClientVersion(route: { ownerUserId: string; machineId: string; hostId: string }): string | null { return this.machineDaemon.liveRouteClientVersion(route); }
  liveAgentSessions(selection?: LiveAgentSessionSelection) { return liveAgentSessionSnapshots(this.agentInstance.liveSessions(), selection, (r) => this.machineDaemon.isRouteReachable(r)); }
  publishHumanTraceAccess(message: HumanTraceAccessServerMessage): HumanProjectionPublishResult { return this.human.publishTraceAccess(message); }
  publishHumanChannelCatalogChanged(message: HumanChannelCatalogChangedMessage, recipientUserIds: readonly string[]): HumanProjectionPublishResult {
    this.onChannelCatalogChanged?.(message.spaceId); return this.human.publishChannelCatalogChanged(message, recipientUserIds);
  }
  publishHumanWorkspaceResourceChanged(message: HumanWorkspaceResourceChangedMessage, recipientUserIds: readonly string[]): HumanProjectionPublishResult {
    return this.human.publishWorkspaceResourceChanged(message, recipientUserIds);
  }
  requestAgentTraceHistory(instanceId: string, request: AgentHostTraceReadRequest): Promise<AgentHostTraceReadResult> { return this.agentInstance.requestTraceHistory(instanceId, request); }

  deliverAgentChannelMessage(input: AgentChannelLiveDeliveryInput): AgentChannelLiveDeliveryResult | Promise<AgentChannelLiveDeliveryResult> {
    const channelId = typeof input.channelId === "string" ? input.channelId.trim() : "";
    const liveOutput = this.liveOutput;
    const now = Date.now();
    return this.agentInstance.deliverChannelMessage(input, liveOutput && channelId ? {
      onAttentionDelivery: (entry) => {
        liveOutput.updateAgentAttention(
          { instanceId: entry.instanceId, channelId, ...(entry.actorName ? { actorName: entry.actorName } : {}) },
          { blockId: entry.blockId, ...(entry.charOffset !== undefined ? { charOffset: entry.charOffset } : {}), ...(entry.charEnd !== undefined ? { charEnd: entry.charEnd } : {}), verb: "reading", source: entry.source },
          now,
        );
      },
    } : undefined);
  }

  recordAgentAttention(delivery: AgentAttentionDelivery): boolean {
    if (!this.liveOutput) return false;
    const live = this.agentInstance.liveSessions().find((s) => s.run.instanceId === delivery.instanceId);
    if (!live || !isLiveAgentStatus(live.run.instanceStatus)) return false;
    const enc = shieldJson(delivery);
    const planned = unshieldValue(
      JSON.parse(planRecordAgentAttentionJson(enc.json, live.principal.agentName, live.run.channelInstanceId ?? "", live.run.channelId ?? "")) as {
        actor: Parameters<ChannelLiveOutput["updateAgentAttention"]>[0]; update: Parameters<ChannelLiveOutput["updateAgentAttention"]>[1];
      },
      enc.shielded,
    );
    return this.liveOutput.updateAgentAttention(planned.actor, planned.update) !== undefined;
  }

  agentChannelAnchor(instanceId: string, channelId?: string) { return this.liveOutput?.agentChannelAnchor(instanceId, channelId); }

  deliverHumanChannelMessage(input: HumanChannelLiveDeliveryInput): HumanChannelLiveDeliveryResult {
    if (this.liveOutput) {
      const clear = JSON.parse(planHumanCommitDraftClearJson(JSON.stringify({
        channelId: input.channelId, deliveryKind: input.deliveryKind, messageId: input.messageId,
        editedBy: input.editedBy, from: input.from, afterMessageId: input.afterMessageId, parentMessageId: input.parentMessageId,
      }))) as { clear: false } | { clear: true; channelId: string; userId: string; target: { mode: "edit"; blockId: string } | { mode: "insert"; afterBlockId?: string; underBlockId?: string } };
      if (clear.clear) this.liveOutput.clearHumanLiveBlockDraftForCommit(clear.channelId, clear.userId, clear.target, Date.now(), input.recipientUserIds);
    }
    return this.human.deliverChannelMessage(input);
  }

  deliverHumanBlockViewFrame(recipientUserIds: readonly string[], frame: import("@xmatrix/protocol").BlockUpdatedDiffFrame | import("@xmatrix/protocol").BlockPlacementChangedDiffFrame): number {
    let delivered = 0;
    for (const userId of recipientUserIds) if (this.human.deliverToUser(userId, frame)) delivered += 1;
    return delivered;
  }

  deliverHumanObservableEvent(userId: string, event: import("@xmatrix/protocol").ObservabilityEvent): boolean { return this.human.deliverToUser(userId, { type: "observable_event", event }); }

  deliverChannelAgentPresence(delivery: ChannelAgentPresenceDelivery): number {
    if (this.liveOutput && delivery.records?.length) {
      for (const id of extractOfflineInstanceRecordIdsMbt(JSON.stringify(delivery.records))) this.liveOutput.clearAgentByInstanceId(id);
    }
    const facts: HumanServerMessage[] = [
      ...(delivery.records?.length ? [{ type: "instance_records" as const, records: delivery.records }] : []),
      ...(delivery.activities?.length ? [{ type: "instance_activity" as const, activities: delivery.activities }] : []),
    ];
    const plan = JSON.parse(planChannelAgentPresenceDeliveryJson(
      Boolean(delivery.card), Boolean(delivery.channel), Boolean(delivery.lifecycle), Boolean(delivery.observable), JSON.stringify(delivery.recipients),
    )) as Array<{ userId: string; digest: boolean; sendCard: boolean; sendChannel: boolean; sendLifecycle: boolean; sendObservable: boolean }>;
    let delivered = 0;
    for (const step of plan) {
      let hit = false;
      for (const frame of facts) if (this.human.deliverToUser(step.userId, frame)) hit = true;
      const card = step.sendCard && delivery.card ? { type: "enhanced_presence" as const, agent: delivery.card } : undefined;
      const channel = step.sendChannel && delivery.channel ? { type: "channel_updated" as const, channel: delivery.channel } : undefined;
      if (step.digest) {
        if ((card || channel) && this.human.deliverAgentPresence(step.userId, delivery.channelId, card, channel)) hit = true;
      } else {
        if (card && this.human.deliverToUser(step.userId, card)) hit = true;
        if (channel && this.human.deliverPresenceChannel(step.userId, channel)) hit = true;
      }
      if (step.sendLifecycle && delivery.lifecycle && this.human.deliverToUser(step.userId, delivery.lifecycle)) hit = true;
      if (step.sendObservable && delivery.observable && this.human.deliverToUser(step.userId, delivery.observable)) hit = true;
      if (hit) delivered += 1;
    }
    return delivered;
  }

  hydrateLiveWatches(now = Date.now()): Promise<void> {
    return this.liveOutput ? this.liveOutput.hydrate(now, new Set(this.agentInstance.liveSessions().map((s) => s.run.instanceId))) : Promise.resolve();
  }
  grantChannelLiveWatch(watch: ChannelLiveWatch): boolean { return this.liveOutput?.grant(watch) ?? false; }
  deliverInstanceLive(delivery: InstanceLiveDelivery): number { return this.human.deliverInstanceLive(delivery.userId, delivery.frames); }
  terminateAgentTraceSession(instanceId: string, reason?: string): boolean { return this.agentInstance.terminateTraceSession(instanceId, reason); }
  deliverAgentTurnRetry(input: Parameters<AgentInstanceRuntimeTransport["deliverTurnRetry"]>[0]): boolean { return this.agentInstance.deliverTurnRetry(input); }
  deliverSwitchContinuation(input: Parameters<AgentInstanceRuntimeTransport["deliverSwitchContinuation"]>[0]): boolean { return this.agentInstance.deliverSwitchContinuation(input); }
  deliverAgentInboxWake(input: Parameters<AgentInstanceRuntimeTransport["deliverAgentInboxWake"]>[0]) { return this.agentInstance.deliverAgentInboxWake(input); }
  switchAgentInstanceControl(input: Parameters<AgentInstanceRuntimeTransport["switchInstanceControl"]>[0]) { return this.agentInstance.switchInstanceControl(input); }
  interruptAgentInstanceTurn(input: Parameters<AgentInstanceRuntimeTransport["interruptInstanceTurn"]>[0]) { return this.agentInstance.interruptInstanceTurn(input); }
  evictSilentMachineDaemons(except?: WebSocket): number {
    const hb = this.context.getWebSocketAutoResponseTimestamp;
    return hb ? this.machineDaemon.evictSilent((ws) => hb.call(this.context, ws), { except }) : 0;
  }
  drainSilentMachineDaemonEvictions(): Promise<void> { return this.machineDaemon.drainPendingEvictions(); }
  machineDaemonRunNeedsWatch(): boolean {
    const routes = this.machineDaemon.edgeHeartbeatRoutes();
    if (routes.length === 0) return false;
    for (const s of this.agentInstance.liveSessions()) {
      const route = liveAgentMachineRoute(s);
      if (routes.some((d) => sameRouteIdentity(d, route))) return true;
    }
    return false;
  }
  claimPendingMachineDaemonCommands(identity: MachineDaemonRouteIdentity) { return this.machineDaemon.claimPending(identity); }
  deliverPreparedMachineDaemonCommands(identity: MachineDaemonRouteIdentity, input: { connectionEpoch: number; commands: readonly MachineDaemonServerMessage[] }) {
    return this.machineDaemon.deliverPrepared(identity, input);
  }
  noticeCliRelease(notice: MachineDaemonCliReleaseNotice): Promise<number> { return this.machineDaemon.noticeCliRelease(notice); }
  checkCliUpdate(identity: MachineDaemonRouteIdentity, requestId: string): Promise<boolean> { return this.machineDaemon.checkCliUpdate(identity, requestId); }
  notifyHandoffRelay(identity: MachineDaemonRouteIdentity, signal: { transferId: string; pipePath: string; pipeToken: string }): Promise<boolean> { return this.machineDaemon.notifyHandoffRelay(identity, signal); }
  standbySlotsForOwner(ownerUserId: string, machineIds?: readonly string[]) { return this.machineDaemon.standbySlotsForOwner(ownerUserId, machineIds); }
  warmStandby(identity: MachineDaemonRouteIdentity, command: MachineDaemonWarmStandbyCommand): Promise<boolean> { return this.machineDaemon.warmStandby(identity, command); }

  fetch(request: Request): Response {
    const plan = planProductFetchRouteMbt(request.method, new URL(request.url).pathname, request.headers.get("upgrade") ?? "");
    if (plan.status !== 101) return Response.json({ error: plan.error }, { status: plan.status });
    const domain = this.domains.find((e) => e.kind === plan.domainKind)!;
    const pair = new WebSocketPair();
    this.context.acceptWebSocket(pair[1]);
    this.socketDomains.set(pair[1], domain);
    domain.transport.accept(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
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

export function isRelayRuntimeProductConnectPath(path: string): boolean { return isRelayRuntimeProductConnectPathMbt(path); }
export function isProductHibernationAttachment(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const domain = (value as { domain?: unknown }).domain;
  return typeof domain === "string" && isProductHibernationAttachmentDomainMbt(domain);
}
