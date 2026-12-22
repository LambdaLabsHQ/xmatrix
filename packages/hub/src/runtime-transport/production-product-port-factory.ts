import {
  readOwnerRegistrationQuotaState,
  readRegistrationQuotaState,
  registrationQuotaKey,
  type RegistrationQuotaReading,
} from "@xmatrix/db";
import {
  decodeChannelSnapshot,
  encodeChannelSnapshot,
  parseInstanceRecord,
  plainRecord,
  presenceInstanceId,
  withRegistrationQuota,
  type AgentInstanceOfflineReason,
  type AgentRegistrationKey,
  type AgentStatus,
  type ChannelMessage,
  type InstanceActivity,
  type InstanceRecord,
  type LlmUsage,
  type SerializedAgent,
  type SerializedChannel,
} from "@xmatrix/protocol";
import type { AgentInstanceServerMessage } from "@xmatrix/protocol/connections/agent-instance";
import type { HumanServerMessage } from "@xmatrix/protocol/connections/human";
import { channelInstanceQuota } from "../registration-quota-presentation";
import { refreshChannelRoutingQuota, runtimeDirectory } from "../runtime";
import { deliverQuotaWakes } from "../quota-waits";
import { postgresDocumentWindows, postgresMessageLiveRecipientUserIds, withPostgresMessageRequestScope } from "../postgres-message-authority";
import { relayRuntimeCellNamed } from "../relay-authority-locator";
import type { Env } from "../types";
import {
  PostgresAgentInstancePort,
  type AgentInstanceRuntimeSignalsPort,
  type PostgresAgentInstancePortDependencies,
} from "./postgres-agent-instance-port";
import {
  AgentInstanceControlResultWaiterRegistry,
  AgentInstanceRuntimeSignalRouter,
  type AgentInstanceRuntimeFanout,
  type AgentInstanceRuntimeSignal,
  type RuntimeAnalyticsSink,
} from "./agent-instance-runtime-signals";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import { mergeAgentInstancePresentation } from "./agent-instance-presentation";
import {
  agentPresenceCard,
  overlayAgentPresenceOnChannel,
  overlayAgentPresenceSnapshot,
  serializeAgentFromSession,
} from "./agent-instance-live-presentation";
import { AgentChannelHistory, type ReadAgentChannelEditedSince, type ReadAgentChannelHistory } from "./agent-channel-history";
import { PostgresHumanPort } from "./postgres-human-port";
import type { AgentInstanceRuntime } from "./agent-instance-run-query";
import { humanFanoutChannelReader, type HumanFanoutChannelReader } from "./human-presence-fanout";
import { InstanceRecordCache } from "./instance-record-cache";
import { channelForSharedPresenceFanout, humanMemberIdsForChannel, visibleHumanUserIds } from "./human-live-presence";
import { PostgresMachineDaemonPort } from "./postgres-machine-daemon-port";
import type { RelayRuntimeLiveOutputPort, RelayRuntimeProductPortFactory } from "./relay-runtime-product-adapter";
import { channelEditedMessagesSinceAs, channelHistoryAs, type RuntimeMessages } from "./runtime-messages";
import { channelAgentPresenceDeliveryBody, type ChannelAgentPresenceRecipient } from "./channel-agent-presence-delivery";
import {
  deliverToAudience,
  runAsRuntimeCell,
  RUNTIME_CHANNEL_AGENT_PRESENCE_URL,
  runtimeJsonRequest,
  type RuntimeAudience,
  type RuntimeLiveDeliverySelf,
} from "./runtime-principal-delivery";
import { RuntimeClientOperationError, runtimeFailureOrigin } from "./runtime-operation-failure";
import {
  liveAgentSnapshotActivity,
  liveAgentSnapshotCard,
  loadLiveAgentPresenceFromRuntime,
  type LiveAgentSessionSnapshot,
} from "./agent-presence-snapshot";
import { relayRuntimeOwnerCellName } from "./runtime-cell-locator";
import { InstanceLiveOutbox, RUNTIME_CHANNEL_LIVE_WATCH_URL, RUNTIME_INSTANCE_LIVE_URL } from "./live-output-delivery";
import { PRESENCE_AUDIENCE_TTL_MS, PresenceAudiences, type PresenceAudience, type PresenceStorage } from "./presence-audiences";
import { readAgentWaitingResolution } from "./working-presence-waiting";
import { boundedMapSet, isNonNegativeSafeInt, omitUndefined, runBackgroundSafe, trimNonEmpty, warnErrorCode } from "./relay-socket-port-shared";

const RUNTIME_SIGNAL_TYPES = new Set<string>([
  "client_network_sample",
  "presence_update",
  "agent_model_switch_result",
  "agent_effort_switch_result",
  "agent_turn_interrupt_result",
  "agent_lifecycle",
  "event_publish",
]);

const PRESENCE_QUOTA_TTL_MS = 60_000;
const LIVE_WATCH_OWNER_CELLS = 32;
const FOCUSED_CHANNEL_AGENTS_READ_TIMEOUT_MS = 1_000;
const CHANNEL_VIEWERS_CACHE_TTL_MS = 30_000;

/** Production composition for RelayRuntime product sockets, built only from Worker/DO bindings. */
export function createProductionRelayRuntimeProductPortFactory(
  env: Env,
  options: {
    readChannel?: HumanFanoutChannelReader;
    readViewers?: (channelId: string) => Promise<readonly string[]>;
    readOwnerQuota?: (ownerUserId: string) => Promise<readonly RegistrationQuotaReading[]>;
    readQuota?: (registration: AgentRegistrationKey) => Promise<LlmUsage | undefined>;
    runtime?: AgentInstanceRuntime;
    messages?: RuntimeMessages;
    agentInbox?: PostgresAgentInstancePortDependencies["agentInbox"];
    readHistory?: ReadAgentChannelHistory;
    readEditedSince?: ReadAgentChannelEditedSince;
    analytics?: RuntimeAnalyticsSink;
    scheduleBackground?: (task: Promise<unknown>) => void;
    runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> };
    storage?: PresenceStorage;
    deliverQuotaWakes?: (env: Env, ownerUserId: string) => Promise<unknown>;
    refreshChannelQuota?: (input: { channelId: string; actorUserId: string }) => Promise<unknown>;
    resolveAgentWaiting?: RelayRuntimeLiveOutputPort["resolveAgentWaiting"];
  } = {},
): RelayRuntimeProductPortFactory {
  const analytics = options.analytics ?? analyticsSinkFromEnv(env);
  const readChannel = options.readChannel ?? humanFanoutChannelReader(env);
  const readViewers = options.readViewers ?? ((channelId: string) => withPostgresMessageRequestScope(env,
    (scope) => postgresMessageLiveRecipientUserIds(env, channelId, scope)));
  const readHistory = options.readHistory ?? postgresAgentChannelHistory(env);
  const readEditedSince = options.readEditedSince ?? postgresAgentChannelEditedSince(env);
  const controlWaiters = new AgentInstanceControlResultWaiterRegistry();
  const liveAgentFanout = new LiveAgentInstanceFanout();
  const instanceRecords = new InstanceRecordCache();
  const signalRouter = new AgentInstanceRuntimeSignalRouter(analytics, liveAgentFanout, controlWaiters);
  const signals = createSignalPort(signalRouter, liveAgentFanout, controlWaiters);
  const readOwnerQuota = options.readOwnerQuota ??
    ((ownerUserId: string) => readOwnerRegistrationQuotaState(runtimeDirectory(env), ownerUserId, crypto.randomUUID()));
  const readQuota = options.readQuota ?? (async (registration: AgentRegistrationKey) =>
    (await readRegistrationQuotaState(runtimeDirectory(env), [registration], crypto.randomUUID()))
      .get(registrationQuotaKey(registration)));
  const audiences = new PresenceAudiences(options.storage);
  const publishedQuotaReadings = new Map<string, string>();
  const channelViewersCache = new Map<string, { viewers: readonly string[]; readAt: number }>();

  const runtimeSelf = options.runtimeSelf;
  const selfCell = (): RuntimeLiveDeliverySelf | undefined => runtimeSelf
    ? { cellName: runtimeSelf.cellName(), fetch: (request) => runtimeSelf.fetch(request) }
    : undefined;
  const background = (task: Promise<unknown>) => {
    if (options.scheduleBackground) options.scheduleBackground(task);
    else void task;
  };
  const toOtherCells = (label: string, audience: RuntimeAudience, url: string, body: unknown) => {
    const self = selfCell();
    return deliverToAudience(omitUndefined({
      env, label, audience, self, skipSelf: self ? true : undefined,
      request: () => runtimeJsonRequest(url, body),
    }));
  };
  const liveOutbox = new InstanceLiveOutbox(
    (userId, body) => toOtherCells("Live output", { humans: [userId] }, RUNTIME_INSTANCE_LIVE_URL, body),
    background,
  );

  const publishQuota = (
    userId: string,
    registration: AgentRegistrationKey,
    quota: LlmUsage | undefined,
    deliver: (userId: string, message: HumanServerMessage) => boolean,
  ) => {
    const key = `${userId}\n${registrationQuotaKey(registration)}`;
    const usage = withRegistrationQuota(undefined, quota);
    const digest = JSON.stringify(usage);
    if (publishedQuotaReadings.get(key) === digest) return;
    boundedMapSet(publishedQuotaReadings, key, digest, 512);
    deliver(userId, { type: "registration_quota", registration, usage });
  };

  const audienceQuota = async (
    instanceId: string,
    audience: PresenceAudience,
    session: Readonly<AgentInstanceRuntimeSession>,
  ): Promise<{ quota: LlmUsage | undefined; read: boolean }> => {
    if (!audience.registration) return { quota: undefined, read: false };
    const held = await audiences.quota(audience.registration);
    const reported = reportedQuotaAt(session);
    if (held && reported <= audience.quotaCheckedThrough && Date.now() - held.readAt < PRESENCE_QUOTA_TTL_MS) {
      return { quota: held.quota, read: false };
    }
    let quota: LlmUsage | undefined;
    try {
      quota = await readQuota(audience.registration);
    } catch {
      return { quota: held?.quota, read: false };
    }
    await audiences.rememberQuota(audience.registration, quota);
    if (reported > audience.quotaCheckedThrough) {
      await audiences.remember(instanceId, { ...audience, quotaCheckedThrough: reported });
    }
    return { quota, read: true };
  };

  const liveChannelAgents = async (ownerUserId: string, channelId: string): Promise<LiveAgentSessionSnapshot[]> => {
    const cell = relayRuntimeOwnerCellName(ownerUserId);
    const runtime = !cell ? undefined
      : runtimeSelf?.cellName() === cell ? runtimeSelf
        : env.RELAY_RUNTIME ? relayRuntimeCellNamed(env, cell) : undefined;
    if (!runtime) return [];
    return loadLiveAgentPresenceFromRuntime(runtime, "https://relay-runtime/", { channelId }, FOCUSED_CHANNEL_AGENTS_READ_TIMEOUT_MS)
      .catch((error: unknown) => {
        warnErrorCode("Live Agent presence of a focused Channel could not be read", error);
        return [];
      });
  };

  const resolveChannelViewers = async (channelId: string): Promise<readonly string[]> => {
    const now = Date.now();
    const cached = channelViewersCache.get(channelId);
    if (cached && now - cached.readAt < CHANNEL_VIEWERS_CACHE_TTL_MS) return cached.viewers;
    const viewers = await readViewers(channelId).catch(() => cached?.viewers ?? []);
    boundedMapSet(channelViewersCache, channelId, { viewers, readAt: now }, 256);
    return viewers;
  };

  const inCell = <Port extends object>(port: Port): Port => runtimeSelf
    ? new Proxy(port, {
        get(target, property, receiver) {
          const value: unknown = Reflect.get(target, property, receiver);
          if (typeof value !== "function") return value;
          return (...args: unknown[]) => runAsRuntimeCell(selfCell()!, () =>
            (value as (...values: unknown[]) => unknown).apply(target, args));
        },
      })
    : port;

  const schedulePresenceAcrossCells = (input: {
    channelId: string;
    reason: "connect" | "update" | "disconnect";
    card?: SerializedAgent;
    channel?: SerializedChannel;
    lifecycle?: HumanServerMessage;
    observable?: HumanServerMessage;
    records?: InstanceRecord[];
    activities?: InstanceActivity[];
    recipients: ChannelAgentPresenceRecipient[];
  }): void => {
    if (!env.RELAY_RUNTIME || input.recipients.length === 0) return;
    const bodies = new Map<string, string>();
    for (const recipient of input.recipients) {
      const body = channelAgentPresenceDeliveryBody({ ...input, recipients: [recipient] });
      if (body) bodies.set(recipient.userId, body);
    }
    const self = selfCell();
    background(deliverToAudience(omitUndefined({
      env,
      label: "Agent presence",
      reason: input.reason,
      audience: { humans: [...bodies.keys()] },
      self,
      skipSelf: self ? true : undefined,
      request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_AGENT_PRESENCE_URL, bodies.get(share.owner)!),
    })).catch((error: unknown) => console.error("Agent presence cross-cell delivery failed", error)));
  };

  return {
    human: () => inCell(PostgresHumanPort.fromEnv({ env })),
    machineDaemon: (terminateInstance, quotaChanged) => inCell(PostgresMachineDaemonPort.fromEnv(omitUndefined({
      env, terminateInstance, runtimeSelf, quotaChanged, keepAlive: options.scheduleBackground,
    }))),
    agentInstance: () => inCell(PostgresAgentInstancePort.fromEnv(omitUndefined({
      env,
      history: new AgentChannelHistory({
        read: readHistory,
        readDocumentWindows: ({ channelId, agentId, messageIds }) => withPostgresMessageRequestScope(env,
          (scope) => postgresDocumentWindows(env, { channelId, principal: { kind: "agent", id: agentId }, messageIds }, scope)),
        readEditedSince,
        serializeAgent: serializeAgentFromSession,
      }),
      signals,
      scheduleBackground: options.scheduleBackground,
      runtimeSelf,
      runtime: options.runtime,
      messages: options.messages,
      agentInbox: options.agentInbox,
      instanceRecords,
    }))),

    onRegistrationQuotaChange: async ({ ownerUserId, deliver }) => {
      runBackgroundSafe(
        options.scheduleBackground,
        Promise.resolve().then(() => (options.deliverQuotaWakes ?? deliverQuotaWakes)(env, ownerUserId)),
        "Quota wait delivery after a probe failed",
      );
      const readings = await readOwnerQuota(ownerUserId).catch((error: unknown) => {
        warnErrorCode("Registration quota read after a probe failed", error);
        return [];
      });
      for (const { registration, usage } of readings) {
        await audiences.rememberQuota(registration, usage);
        publishQuota(ownerUserId, registration, usage, deliver);
      }
    },

    onChannelFocus: async ({ userId, channelId, send, grantLiveWatch }) => {
      const payload = await readChannel(channelId, userId, "agent-presence");
      if (!payload) return;
      const { instances, owners } = channelPresenceOwners(payload.channel);
      if (grantLiveWatch && payload.channel.spaceId) {
        grantLiveWatch({
          spaceId: payload.channel.spaceId,
          instanceOwnerUserIds: owners.slice(0, LIVE_WATCH_OWNER_CELLS),
          canWrite: payload.canWrite === true,
        });
      }
      if (!instances?.size) return;
      if ([...instances.values()].some((instance) => instance.usage?.quotaState !== "observed")) {
        const refreshQuota = options.refreshChannelQuota ?? ((input) => refreshChannelRoutingQuota(env, input));
        runBackgroundSafe(
          options.scheduleBackground,
          Promise.resolve().then(() => refreshQuota({ channelId, actorUserId: userId })),
          "Quota refresh for an opened Channel failed",
        );
      }
      const records = (payload.channel.instanceRecords ?? []).map(parseInstanceRecord);
      if (records.length > 0) send({ type: "instance_records", records });
      await Promise.all(owners.map(async (owner) => {
        for (const snapshot of await liveChannelAgents(owner, channelId)) {
          if (!instances.has(presenceInstanceId(snapshot.instanceId))) continue;
          const activity = liveAgentSnapshotActivity(snapshot);
          if (activity) send({ type: "instance_activity", activities: [activity] });
          send(liveAgentSnapshotCard(snapshot, channelInstanceQuota(payload.channel, snapshot.instanceId)));
        }
      }));
    },

    liveOutput: {
      authorizeWatch: async ({ userId, channelId }) => {
        const payload = await readChannel(channelId, userId, "live-output");
        const spaceId = payload?.channel.spaceId;
        if (!payload || !spaceId) return undefined;
        return {
          spaceId,
          instanceOwnerUserIds: channelPresenceOwners(payload.channel).owners.slice(0, LIVE_WATCH_OWNER_CELLS),
          canWrite: payload.canWrite === true,
        };
      },
      registerWatch: (watch, instanceOwnerUserIds) => {
        if (!env.RELAY_RUNTIME || instanceOwnerUserIds.length === 0) return;
        runBackgroundSafe(
          background,
          toOtherCells("Live output watch", { humans: [], instanceOwners: instanceOwnerUserIds }, RUNTIME_CHANNEL_LIVE_WATCH_URL, watch),
          "Live output watch did not reach every cell",
        );
      },
      inAnotherCell: (userId) => Boolean(env.RELAY_RUNTIME) && runtimeSelf !== undefined &&
        runtimeSelf.cellName() !== relayRuntimeOwnerCellName(userId),
      deliverFrame: (userId, encodedFrame) => { liveOutbox.add(userId, encodedFrame); },
      deliverFramesImmediate: (userId, encodedFrames) => { liveOutbox.flushImmediate(userId, encodedFrames); },
      resolveChannelViewers,
      resolveAgentWaiting: options.resolveAgentWaiting ?? ((input) => readAgentWaitingResolution(env, input)),
    },

    onChannelCatalogChanged: (spaceId) => {
      channelViewersCache.clear();
      runBackgroundSafe(options.scheduleBackground, audiences.forgetSpace(spaceId), "Presence audiences of a changed Space could not be forgotten");
    },

    onAgentPresenceChange: async ({
      reason, session, status: reportedStatus, deliver, deliverAgentPresence, deliverPresenceChannel, machineReachable,
    }) => {
      const shown = (
        live: Readonly<AgentInstanceRuntimeSession>,
        status: AgentStatus | undefined,
      ): { status?: AgentStatus; offlineReason?: AgentInstanceOfflineReason } =>
        machineReachable && !machineReachable(live) ? { status: "offline", offlineReason: "machine_offline" } : { status };
      const { status, offlineReason } = reason === "disconnect"
        ? { status: reportedStatus, offlineReason: undefined }
        : shown(session, reportedStatus);
      const ownerUserId = session.principal.ownerUserId;
      const instanceId = session.run.instanceId;
      const activity = reason === "disconnect" ? undefined : instanceActivityOf(session);
      const sendFacts = (userId: string, record: InstanceRecord | undefined) => {
        if (record) deliver(userId, { type: "instance_records", records: [record] });
        if (activity) deliver(userId, { type: "instance_activity", activities: [activity] });
      };
      const finishPresence = (input: {
        card?: SerializedAgent; channel?: SerializedChannel; lifecycle?: HumanServerMessage;
        observable?: HumanServerMessage; record?: InstanceRecord; recipients: ChannelAgentPresenceRecipient[];
      }) => schedulePresenceAcrossCells(omitUndefined({
        channelId: session.run.channelId, reason, card: input.card, channel: input.channel,
        lifecycle: input.lifecycle, observable: input.observable, recipients: input.recipients,
        records: input.record ? [input.record] : undefined,
        activities: activity ? [activity] : undefined,
      }));
      const known = reason === "update" ? await audiences.audience(instanceId) : undefined;
      if (reason === "disconnect") await audiences.forget(instanceId);

      if (known && known.channelId === session.run.channelId && Date.now() - known.readAt < PRESENCE_AUDIENCE_TTL_MS) {
        const viewers = await readViewers(session.run.channelId).catch((error: unknown) => {
          warnErrorCode("Agent presence viewers could not be read", error);
          return [] as readonly string[];
        });
        const { quota: accountQuota, read } = await audienceQuota(instanceId, known, session);
        if (read && known.registration) publishQuota(ownerUserId, known.registration, accountQuota, deliver);
        const card = humanEnhancedPresenceFrame(session, status, offlineReason, accountQuota);
        const record = instanceRecords.get(instanceId);
        const recipients: ChannelAgentPresenceRecipient[] = [];
        for (const userId of new Set([ownerUserId, ...viewers])) {
          sendFacts(userId, record);
          deliverAgentPresence(userId, session.run.channelId, card, undefined);
          recipients.push({ userId, digest: true, card: true, channel: false, immediate: [] });
        }
        return finishPresence({ card: card.agent, record, recipients });
      }

      const live = liveAgentFanout.sessions().filter((candidate) => candidate.run.instanceId !== instanceId);
      const payload = await readChannel(session.run.channelId, ownerUserId, "agent-presence", session.principal.spaceId, [instanceId]);
      const answered = payload?.channel.instanceRecords?.find((entry) => entry.id === instanceId);
      const readRecord = answered ? parseInstanceRecord(answered) : undefined;
      const record = reason === "disconnect" ? readRecord : readRecord ? instanceRecords.remember(readRecord) : instanceRecords.get(instanceId);
      if (reason === "disconnect") instanceRecords.forget(instanceId);
      sendFacts(ownerUserId, record);

      const accountQuota = payload ? channelInstanceQuota(payload.channel, instanceId) : undefined;
      const registration = payload && decodeChannelSnapshot(payload.channel).presence?.instances
        .get(presenceInstanceId(instanceId))?.registration;
      if (registration) {
        await audiences.rememberQuota(registration, accountQuota);
        publishQuota(ownerUserId, registration, accountQuota, deliver);
      }

      const recipients: ChannelAgentPresenceRecipient[] = [];
      const lifecycle = reason === "disconnect" ? agentLifecycleOfflineFrame(session) : undefined;
      const observable: HumanServerMessage | undefined = reason === "disconnect" ? {
        type: "observable_event",
        event: {
          id: crypto.randomUUID(),
          type: "agent_disconnected",
          workspaceUserId: ownerUserId,
          agentId: session.principal.agentId,
          agentName: session.principal.agentName,
          channelId: session.run.channelId,
          metadata: { reason: "websocket_closed", instanceId },
          timestamp: new Date().toISOString(),
        },
      } : undefined;
      if (lifecycle && observable) {
        deliver(ownerUserId, lifecycle);
        deliver(ownerUserId, observable);
        recipients.push({ userId: ownerUserId, digest: false, card: false, channel: false, immediate: ["lifecycle", "observable"] });
      }
      const enhancedPresence = reason === "disconnect" ? undefined : humanEnhancedPresenceFrame(session, status, offlineReason, accountQuota);
      if (enhancedPresence) {
        const digest = reason === "update";
        if (digest) deliverAgentPresence(ownerUserId, session.run.channelId, enhancedPresence, undefined);
        else deliver(ownerUserId, enhancedPresence);
        recipients.push({ userId: ownerUserId, digest, card: true, channel: false, immediate: [] });
      }

      let sharedChannel: SerializedChannel | undefined;
      if (payload) {
        payload.channel = overlayAgentPresenceOnChannel(payload.channel, omitUndefined({ reason, session, status, offlineReason }));
        let snapshot = decodeChannelSnapshot(payload.channel);
        for (const liveSession of live) {
          if (liveSession.run.channelId !== session.run.channelId ||
              !snapshot.presence?.instances.has(presenceInstanceId(liveSession.run.instanceId))) continue;
          snapshot = overlayAgentPresenceSnapshot(snapshot, {
            reason: "update", session: liveSession, ...shown(liveSession, liveSession.run.instanceStatus),
          });
        }
        payload.channel = encodeChannelSnapshot(snapshot);
        if (reason !== "disconnect") {
          await audiences.remember(instanceId, omitUndefined({
            channelId: session.run.channelId,
            spaceId: payload.channel.spaceId,
            readAt: Date.now(),
            registration,
            quotaCheckedThrough: reportedQuotaAt(session),
          }));
        }
        sharedChannel = channelForSharedPresenceFanout(payload.channel);
        const humanMemberIds = humanMemberIdsForChannel(payload.channel, payload.openChannelHumanMemberIdsBySpace);
        for (const userId of visibleHumanUserIds(humanMemberIds)) {
          const card = enhancedPresence && userId !== ownerUserId ? enhancedPresence : undefined;
          if (userId !== ownerUserId) sendFacts(userId, record);
          const channelFrame = { type: "channel_updated" as const, channel: sharedChannel };
          const digest = reason === "update";
          const immediate: Array<"lifecycle" | "observable"> = [];
          if (digest) {
            deliverAgentPresence(userId, session.run.channelId, card, channelFrame);
          } else {
            if (card) deliver(userId, card);
            deliverPresenceChannel(userId, channelFrame);
            if (userId !== ownerUserId && lifecycle) {
              deliver(userId, lifecycle);
              immediate.push("lifecycle");
            }
          }
          recipients.push({ userId, digest, card: Boolean(card), channel: true, immediate });
        }
      }
      finishPresence({ card: enhancedPresence?.agent, channel: sharedChannel, lifecycle, observable, record, recipients });
    },
  };
}

function channelPresenceOwners(channel: SerializedChannel) {
  const instances = decodeChannelSnapshot(channel).presence?.instances;
  const owners = [...new Set([...(instances?.values() ?? [])].map((instance) => instance.registration.ownerUserId))];
  return { instances, owners };
}

function instanceActivityOf(session: Readonly<AgentInstanceRuntimeSession>): InstanceActivity | undefined {
  const version = session.run.connectionVersion;
  if (version === undefined) return undefined;
  return liveAgentSnapshotActivity({
    ...session.run,
    presentation: session.presentation,
    revision: { version, sequence: session.run.presenceSequence ?? 0 },
  });
}

function reportedQuotaAt(session: Readonly<AgentInstanceRuntimeSession>): number {
  const at = Date.parse(session.presentation?.usage?.quotaObservedAt ?? "");
  return Number.isFinite(at) ? at : Number.NEGATIVE_INFINITY;
}

function createSignalPort(
  router: AgentInstanceRuntimeSignalRouter,
  fanout: LiveAgentInstanceFanout,
  controlWaiters: AgentInstanceControlResultWaiterRegistry,
): AgentInstanceRuntimeSignalsPort {
  return {
    async publish(session, message) {
      if (!RUNTIME_SIGNAL_TYPES.has(message.type)) {
        throw new Error(`Unsupported Agent Instance runtime signal: ${message.type}`);
      }
      await router.route(session, message as AgentInstanceRuntimeSignal);
      return undefined;
    },
    async awaitControlResult(binding, timeoutMs) {
      const result = await controlWaiters.register(binding, timeoutMs);
      return omitUndefined({
        value: result.value || undefined,
        error: result.error || undefined,
        interruptedTurn: result.interruptedTurn ? true : undefined,
        queued: result.queued ? true : undefined,
        interruptOutcome: result.interruptOutcome || undefined,
        executionId: result.executionId || undefined,
      });
    },
    connected: (session, deliver) => fanout.connected(session, deliver),
    disconnected: (session) => fanout.disconnected(session),
  };
}

interface LiveAgentTarget {
  session: Readonly<AgentInstanceRuntimeSession>;
  deliver(message: AgentInstanceServerMessage): Promise<void>;
}

/** Same-DO, same-owner/channel live fanout. Owns no durable or Authority state. */
class LiveAgentInstanceFanout implements AgentInstanceRuntimeFanout {
  private readonly targets = new Map<string, LiveAgentTarget>();

  connected(
    session: Readonly<AgentInstanceRuntimeSession>,
    deliver: (message: AgentInstanceServerMessage) => Promise<void>,
  ): void {
    this.targets.set(session.run.instanceId, { session, deliver });
  }

  disconnected(session: Readonly<AgentInstanceRuntimeSession>): void {
    if (this.targets.get(session.run.instanceId)?.session === session) this.targets.delete(session.run.instanceId);
  }

  sessions(): readonly Readonly<AgentInstanceRuntimeSession>[] {
    return [...this.targets.values()].map(({ session }) => session);
  }

  async publish(session: Readonly<AgentInstanceRuntimeSession>, message: AgentInstanceRuntimeSignal): Promise<void> {
    if (this.targets.get(session.run.instanceId)?.session !== session) {
      throw new RuntimeClientOperationError("agent_delivery_binding_stale");
    }
    const outbound = liveAgentSignalMessage(session, message);
    if (!outbound) return;
    const recipients = [...this.targets.values()].filter(({ session: candidate }) =>
      candidate !== session &&
      candidate.principal.ownerUserId === session.principal.ownerUserId &&
      candidate.principal.channelId === session.principal.channelId);
    await Promise.all(recipients.map(async (recipient) => {
      try {
        await recipient.deliver(outbound);
      } catch (error) {
        const instanceId = recipient.session.run.instanceId;
        if (error instanceof RuntimeClientOperationError && error.failure.code === "agent_delivery_binding_stale") {
          if (this.targets.get(instanceId) === recipient) this.targets.delete(instanceId);
          return;
        }
        console.warn("Agent Instance live signal was not delivered", { instanceId, ...runtimeFailureOrigin(error) });
      }
    }));
  }
}

function humanEnhancedPresenceFrame(
  session: Readonly<AgentInstanceRuntimeSession>,
  status: AgentStatus | undefined,
  offlineReason: AgentInstanceOfflineReason | undefined,
  accountQuota: LlmUsage | undefined,
): Extract<HumanServerMessage, { type: "enhanced_presence" }> {
  return agentPresenceCard(session, omitUndefined({
    status, offlineReason, registrationQuota: accountQuota, executionKey: session.principal.executionKey,
  }));
}

function liveAgentSignalMessage(
  session: Readonly<AgentInstanceRuntimeSession>,
  message: AgentInstanceRuntimeSignal,
): AgentInstanceServerMessage | undefined {
  if (message.type === "presence_update") {
    const presentation = mergeAgentInstancePresentation(session.presentation, message);
    const status = message.status ?? session.run.instanceStatus;
    return { type: "enhanced_presence", agent: { ...serializeAgentFromSession(session, presentation, status), status } };
  }
  if (message.type === "agent_lifecycle") {
    return {
      type: "agent_lifecycle",
      channelId: message.channelId ?? session.principal.channelId,
      agentId: session.principal.agentId,
      instanceId: session.run.instanceId,
      agentName: session.principal.agentName,
      layer: message.layer,
      status: message.status,
      reason: message.reason,
      detail: message.detail,
      snapshot: message.snapshot,
      ts: message.ts ?? new Date().toISOString(),
    };
  }
  if (message.type === "event_publish") {
    const requestedTimestamp = typeof message.timestamp === "string" && message.timestamp.length <= 64 &&
      Number.isFinite(Date.parse(message.timestamp)) ? message.timestamp : undefined;
    return {
      type: "observable_event",
      event: {
        id: trimNonEmpty(message.eventId, 160) ?? crypto.randomUUID(),
        type: "event_published",
        workspaceUserId: session.principal.ownerUserId,
        agentId: session.principal.agentId,
        agentName: session.principal.agentName,
        channelId: message.channelId,
        metadata: { eventType: message.eventType, payload: enrichAgentEventPayload(session, message.channelId, message.payload) },
        timestamp: requestedTimestamp ?? new Date().toISOString(),
      },
    };
  }
  return undefined;
}

function analyticsSinkFromEnv(env: Env): RuntimeAnalyticsSink {
  const dataset = env.DIAGNOSTICS_AE;
  if (dataset && typeof dataset.writeDataPoint === "function") {
    return {
      writeDataPoint(event) {
        try { dataset.writeDataPoint(event); } catch { /* Best-effort analytics. */ }
      },
    };
  }
  return { writeDataPoint() {} };
}

export function postgresAgentChannelHistory(env: Env): ReadAgentChannelHistory {
  return async ({ agentId, ...read }) => {
    const payload = await channelHistoryAs(env, { ...read, principal: { kind: "agent", id: agentId } }) as {
      messages?: ChannelMessage[];
      historyHeadSequence?: number;
      principalAckedSequence?: number;
      contentAuthority?: { contentRevision?: number };
    };
    const messages = (Array.isArray(payload.messages) ? payload.messages : []).map(withPresentableSender);
    const headFromMessages = Math.max(0, ...messages.map((entry) => Number(entry.sequence) || 0));
    const rawRev = payload.contentAuthority?.contentRevision;
    return {
      messages,
      headSequence: Math.max(0, typeof payload.historyHeadSequence === "number" ? payload.historyHeadSequence : headFromMessages),
      ackedSequence: Math.max(0, Number(payload.principalAckedSequence) || 0),
      ...(isNonNegativeSafeInt(rawRev) ? { contentRevision: rawRev } : {}),
    };
  };
}

export function postgresAgentChannelEditedSince(env: Env): ReadAgentChannelEditedSince {
  return async ({ agentId, ...read }) => {
    const payload = await channelEditedMessagesSinceAs(env, { ...read, principal: { kind: "agent", id: agentId } });
    return omitUndefined({
      entries: payload.entries.map((entry) => ({
        message: withPresentableSender(entry.message as unknown as ChannelMessage),
        notifyAgentsMaxVersion: entry.notifyAgentsMaxVersion,
        notifyMentionScope: entry.notifyMentionScope,
        notifyingEdits: entry.notifyingEdits,
      })),
      hasMore: payload.hasMore,
      nextCursor: payload.nextCursor,
    });
  };
}

function withPresentableSender(entry: ChannelMessage): ChannelMessage {
  const from = plainRecord(entry.from) ?? {};
  const kind = typeof from.kind === "string" ? from.kind : "user";
  const userId = trimNonEmpty(from.userId) ??
    (typeof from.identityId === "string" ? from.identityId.replace(/^user:/, "") : "unknown");
  const label = trimNonEmpty(from.label) ?? trimNonEmpty(from.name) ?? userId;
  const email = trimNonEmpty(from.email) ?? `${userId}@xmatrix.local`;
  return { ...entry, from: { ...from, kind, userId, label, email } } as ChannelMessage;
}

function enrichAgentEventPayload(
  session: Readonly<AgentInstanceRuntimeSession>,
  channelId: string,
  payload: unknown,
): Record<string, unknown> {
  const record = plainRecord(payload) ?? {};
  const agentRecord = plainRecord(record.agent) ?? {};
  return {
    ...record,
    channelId,
    agent: {
      ...agentRecord,
      id: session.principal.agentId,
      name: session.principal.agentName,
      instanceId: session.run.instanceId,
      channelInstanceId: session.run.channelInstanceId || "1",
      runtimeInstanceId: session.run.instanceId,
    },
  };
}

function agentLifecycleOfflineFrame(session: Readonly<AgentInstanceRuntimeSession>) {
  return {
    type: "agent_lifecycle" as const,
    ts: new Date().toISOString(),
    layer: "transport" as const,
    status: "offline" as const,
    reason: "websocket_closed" as const,
    agentId: session.principal.agentId,
    agentName: session.principal.agentName,
    channelId: session.run.channelId,
    instanceId: session.run.instanceId,
    channelInstanceId: session.run.channelInstanceId || "1",
  };
}
