import { readOwnerRegistrationQuotaState, readRegistrationQuotaState, registrationQuotaKey,
  type RegistrationQuotaReading } from "@xmatrix/db";
import { decodeChannelSnapshot, encodeChannelSnapshot, parseInstanceRecord, presenceInstanceId, withRegistrationQuota,
  type InstanceActivity, type InstanceRecord } from "@xmatrix/protocol";
import type {
  AgentInstanceOfflineReason,
  AgentRegistrationKey,
  AgentStatus,
  ChannelMessage,
  LlmUsage,
  SerializedAgent,
  SerializedChannel,
} from "@xmatrix/protocol";
import { channelInstanceQuota } from "../registration-quota-presentation";
import { refreshChannelRoutingQuota, runtimeDirectory } from "../runtime";
import { deliverQuotaWakes } from "../quota-waits";
import type { AgentInstanceServerMessage } from "@xmatrix/protocol/connections/agent-instance";
import type { HumanServerMessage } from "@xmatrix/protocol/connections/human";
import type { Env } from "../types";
import {
  PostgresAgentInstancePort,
  type AgentInstanceRuntimeSignalsPort,
  type PostgresAgentInstancePortDependencies,
} from "./postgres-agent-instance-port";
import {
  AgentInstanceControlResultWaiterRegistry,
  AgentInstanceRuntimeSignalRouter,
  type AgentInstanceRuntimeSignal,
  type AgentInstanceRuntimeFanout,
  type RuntimeAnalyticsSink,
} from "./agent-instance-runtime-signals";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import {
  mergeAgentInstancePresentation,
} from "./agent-instance-presentation";
import {
  agentPresenceCard, overlayAgentPresenceOnChannel, overlayAgentPresenceSnapshot,
  serializeAgentFromSession,
} from "./agent-instance-live-presentation";
import {
  AgentChannelHistory,
  type ReadAgentChannelEditedSince,
  type ReadAgentChannelHistory,
} from "./agent-channel-history";
import { PostgresHumanPort } from "./postgres-human-port";
import type { AgentInstanceRuntime } from "./agent-instance-run-query";
import { humanFanoutChannelReader, type HumanFanoutChannelReader } from "./human-presence-fanout";
import { InstanceRecordCache } from "./instance-record-cache";
import {
  channelForSharedPresenceFanout,
  humanMemberIdsForChannel,
  visibleHumanUserIds,
} from "./human-live-presence";
import { postgresDocumentWindows, postgresMessageLiveRecipientUserIds, withPostgresMessageRequestScope } from "../postgres-message-authority";
import { PostgresMachineDaemonPort } from "./postgres-machine-daemon-port";
import type {
  RelayRuntimeLiveOutputPort,
  RelayRuntimeProductPortFactory,
} from "./relay-runtime-product-adapter";
import { channelEditedMessagesSinceAs, channelHistoryAs, type RuntimeMessages } from "./runtime-messages";
import {
  channelAgentPresenceDeliveryBody,
  type ChannelAgentPresenceRecipient,
} from "./channel-agent-presence-delivery";
import {
  deliverToAudience,
  runAsRuntimeCell,
  RUNTIME_CHANNEL_AGENT_PRESENCE_URL,
  runtimeJsonRequest,
  type RuntimeAudience,
} from "./runtime-principal-delivery";
import { RuntimeClientOperationError, runtimeFailureOrigin } from "./runtime-operation-failure";
import {
  liveAgentSnapshotActivity,
  liveAgentSnapshotCard,
  loadLiveAgentPresenceFromRuntime,
  type LiveAgentSessionSnapshot,
} from "./agent-presence-snapshot";
import { relayRuntimeOwnerCellName } from "./runtime-cell-locator";
import {
  InstanceLiveOutbox, RUNTIME_CHANNEL_LIVE_WATCH_URL, RUNTIME_INSTANCE_LIVE_URL,
} from "./live-output-delivery";
import { relayRuntimeCellNamed } from "../relay-authority-locator";
import {
  PRESENCE_AUDIENCE_TTL_MS, PresenceAudiences, type PresenceAudience, type PresenceStorage,
} from "./presence-audiences";
import { readAgentWaitingResolution } from "./working-presence-waiting";

const RUNTIME_SIGNAL_TYPES = new Set<string>([
  "client_network_sample",
  "presence_update",
  "agent_model_switch_result",
  "agent_effort_switch_result",
  "agent_turn_interrupt_result",
  "agent_lifecycle",
  "event_publish",
]);

/**
 * Production composition for RelayRuntime product sockets, built only from
 * Worker/DO bindings. Every port answers from PostgreSQL.
 */
export function createProductionRelayRuntimeProductPortFactory(
  env: Env,
  options: {
    /** How presence fanout reads a Channel as a Human; PostgreSQL by default. */
    readChannel?: HumanFanoutChannelReader;
    /**
     * Who may read a Channel now, as the authority answers it; PostgreSQL by
     * default. Every status report asks: who may see an Agent's work is never
     * taken from a remembered read.
     */
    readViewers?: (channelId: string) => Promise<readonly string[]>;
    /** Every registration of one owner with its quota reading; PostgreSQL by default. */
    readOwnerQuota?: (ownerUserId: string) => Promise<readonly RegistrationQuotaReading[]>;
    /** One registration's quota reading; PostgreSQL by default. */
    readQuota?: (registration: AgentRegistrationKey) => Promise<LlmUsage | undefined>;
    /** The Agent Instance socket's Run and Instance facts; PostgreSQL by default. */
    runtime?: AgentInstanceRuntime;
    /** The Agent Instance socket's message commands; PostgreSQL by default. */
    messages?: RuntimeMessages;
    agentInbox?: PostgresAgentInstancePortDependencies["agentInbox"];
    /** How Agent sockets read Channel history; PostgreSQL by default. */
    readHistory?: ReadAgentChannelHistory;
    /** How Agent sockets catch up edited blocks at or below their waterline; PostgreSQL by default. */
    readEditedSince?: ReadAgentChannelEditedSince;
    analytics?: RuntimeAnalyticsSink;
    /** Durable Object waitUntil boundary for post-commit delivery/orchestration. */
    scheduleBackground?: (task: Promise<unknown>) => void;
    /** This Runtime cell; live fanout must not RPC back into the same object. */
    runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> };
    /** This Runtime cell's own storage, which outlives its hibernation. */
    storage?: PresenceStorage;
    /** Deliver an owner's quota waits a reading made ready; PostgreSQL by default. */
    deliverQuotaWakes?: (env: Env, ownerUserId: string) => Promise<unknown>;
    /**
     * Ask the daemons behind a Channel's Agents to read the quota no current
     * reading covers, as `actorUserId`; at most once a minute per daemon.
     */
    refreshChannelQuota?: (input: { channelId: string; actorUserId: string }) => Promise<unknown>;
    /** Resolves structured `waitingOn` for a waiting Agent Run; PostgreSQL by default. */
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
  // Each live connection's last written Instance record, as the database answered it.
  const instanceRecords = new InstanceRecordCache();
  const signalRouter = new AgentInstanceRuntimeSignalRouter(
    analytics,
    liveAgentFanout,
    controlWaiters,
  );
  const signals = createSignalPort(signalRouter, liveAgentFanout, controlWaiters);
  const readOwnerQuota = options.readOwnerQuota ??
    ((ownerUserId: string) => readOwnerRegistrationQuotaState(runtimeDirectory(env), ownerUserId, crypto.randomUUID()));
  // Delivery deduplication only. Readings always come from the directory authority.
  const publishedQuotaReadings = new Map<string, string>();
  /* A registration's reading reaches this cell's user once per change, and
     the client applies it to every Agent it shows under the registration.
     Other people's sockets live in their own cells: they see the reading on
     the presence cards of the Agents they watch. */
  const publishQuota = (userId: string, registration: AgentRegistrationKey, quota: LlmUsage | undefined,
    deliver: (userId: string, message: HumanServerMessage) => boolean) => {
    const key = `${userId}\n${registrationQuotaKey(registration)}`;
    const usage = withRegistrationQuota(undefined, quota);
    const digest = JSON.stringify(usage);
    if (publishedQuotaReadings.get(key) === digest) return;
    if (publishedQuotaReadings.size >= 512) publishedQuotaReadings.delete(publishedQuotaReadings.keys().next().value!);
    publishedQuotaReadings.set(key, digest);
    deliver(userId, { type: "registration_quota", registration, usage });
  };
  const readQuota = options.readQuota ?? (async (registration: AgentRegistrationKey) =>
    (await readRegistrationQuotaState(runtimeDirectory(env), [registration], crypto.randomUUID()))
      .get(registrationQuotaKey(registration)));
  /* A status report from a working Agent is the frequent case. It reuses the
     registration and quota the Instance's last Channel read gave, and reads
     only who may see the Channel now: joining and leaving read the whole
     Channel again, a catalog change in its Space forgets what was remembered,
     and the quota is read again when the Instance reports a newer provider
     reading or a minute passes. */
  const audiences = new PresenceAudiences(options.storage);
  /** The registration's reading for a status report, and whether this report read it. */
  const audienceQuota = async (instanceId: string, audience: PresenceAudience,
    session: Readonly<AgentInstanceRuntimeSession>): Promise<{ quota: LlmUsage | undefined; read: boolean }> => {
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
      // The reading held stays shown; the next report tries again.
      return { quota: held?.quota, read: false };
    }
    await audiences.rememberQuota(audience.registration, quota);
    if (reported > audience.quotaCheckedThrough) {
      await audiences.remember(instanceId, { ...audience, quotaCheckedThrough: reported });
    }
    return { quota, read: true };
  };

  /* Each call of a port runs as this cell's work, so what it publishes, however
     deep in the code that commits it, serves this cell's own sockets locally. */
  const runtimeSelf = options.runtimeSelf;
  /**
   * One Channel's live Instances as their owner's cell holds them; none when it
   * cannot say within the deadline. The card is a head start: the Instance's
   * next report brings the same.
   */
  const liveChannelAgents = async (ownerUserId: string, channelId: string): Promise<LiveAgentSessionSnapshot[]> => {
    const cell = relayRuntimeOwnerCellName(ownerUserId);
    const runtime = !cell ? undefined
      : runtimeSelf?.cellName() === cell ? runtimeSelf
        : env.RELAY_RUNTIME ? relayRuntimeCellNamed(env, cell) : undefined;
    if (!runtime) return [];
    return loadLiveAgentPresenceFromRuntime(runtime, "https://relay-runtime/", { channelId },
      FOCUSED_CHANNEL_AGENTS_READ_TIMEOUT_MS).catch((error: unknown) => {
      console.warn("Live Agent presence of a focused Channel could not be read", {
        errorCode: error instanceof Error ? error.name : "unknown",
      });
      return [];
    });
  };
  const background = (task: Promise<unknown>) => {
    if (options.scheduleBackground) options.scheduleBackground(task);
    else void task;
  };
  /** A live output request to other cells: this cell served its own sockets in process. */
  const toOtherCells = (label: string, audience: RuntimeAudience, url: string, body: unknown) => deliverToAudience({
    env, label, audience,
    ...(runtimeSelf ? { self: { cellName: runtimeSelf.cellName(), fetch: (request: Request) => runtimeSelf.fetch(request) },
      skipSelf: true } : {}),
    request: () => runtimeJsonRequest(url, body),
  });
  const liveOutbox = new InstanceLiveOutbox(
    (userId, body) => toOtherCells("Live output", { humans: [userId] }, RUNTIME_INSTANCE_LIVE_URL, body), background);
  /** Short-lived in-cell cache of Channel Human viewers so real-time drafts never query PG per keystroke. */
  const channelViewersCache = new Map<string, { viewers: readonly string[]; readAt: number }>();
  const CHANNEL_VIEWERS_CACHE_TTL_MS = 30_000;
  const resolveChannelViewers = async (channelId: string): Promise<readonly string[]> => {
    const now = Date.now();
    const cached = channelViewersCache.get(channelId);
    if (cached && now - cached.readAt < CHANNEL_VIEWERS_CACHE_TTL_MS) return cached.viewers;
    const viewers = await readViewers(channelId).catch(() => cached?.viewers ?? []);
    if (channelViewersCache.size >= 256 && !channelViewersCache.has(channelId)) {
      channelViewersCache.delete(channelViewersCache.keys().next().value!);
    }
    channelViewersCache.set(channelId, { viewers, readAt: now });
    return viewers;
  };
  const inCell = <Port extends object>(port: Port): Port => runtimeSelf ? new Proxy(port, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => runAsRuntimeCell(
        { cellName: runtimeSelf.cellName(), fetch: (request) => runtimeSelf.fetch(request) },
        () => (value as (...values: unknown[]) => unknown).apply(target, args));
    },
  }) : port;

  return {
    human: () => inCell(PostgresHumanPort.fromEnv({ env })),
    machineDaemon: (terminateInstance, quotaChanged) => inCell(PostgresMachineDaemonPort.fromEnv({
      env, terminateInstance,
      ...(options.runtimeSelf ? { runtimeSelf: options.runtimeSelf } : {}),
      ...(quotaChanged ? { quotaChanged } : {}),
      ...(options.scheduleBackground ? { keepAlive: options.scheduleBackground } : {}),
    })),
    agentInstance: () => inCell(PostgresAgentInstancePort.fromEnv({
      env,
      history: new AgentChannelHistory({
        read: readHistory,
        readDocumentWindows: ({ channelId, agentId, messageIds }) => withPostgresMessageRequestScope(env,
          scope => postgresDocumentWindows(env, { channelId, principal: { kind: "agent", id: agentId }, messageIds }, scope)),
        readEditedSince,
        serializeAgent: serializeAgentFromSession,
      }),
      signals,
      ...(options.scheduleBackground
        ? { scheduleBackground: options.scheduleBackground }
        : {}),
      ...(options.runtimeSelf ? { runtimeSelf: options.runtimeSelf } : {}),
      ...(options.runtime ? { runtime: options.runtime } : {}),
      ...(options.messages ? { messages: options.messages } : {}),
      ...(options.agentInbox ? { agentInbox: options.agentInbox } : {}),
      instanceRecords,
    })),
    onRegistrationQuotaChange: async ({ ownerUserId, deliver }) => {
      // A reading with headroom may have made a refused summon's wait ready:
      // deliver it beside the report, never holding up the daemon's answer.
      const delivery = Promise.resolve().then(() => (options.deliverQuotaWakes ?? deliverQuotaWakes)(env, ownerUserId))
        .catch((error: unknown) => console.warn("Quota wait delivery after a probe failed", {
          errorCode: error instanceof Error ? error.name : "unknown",
        }));
      if (options.scheduleBackground) options.scheduleBackground(delivery);
      // A probe of one machine can move a pool the owner's other machines share.
      const readings = await readOwnerQuota(ownerUserId).catch((error: unknown) => {
        console.warn("Registration quota read after a probe failed", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
        return [];
      });
      for (const { registration, usage } of readings) {
        await audiences.rememberQuota(registration, usage);
        publishQuota(ownerUserId, registration, usage, deliver);
      }
    },
    onChannelFocus: async ({ userId, channelId, send, grantLiveWatch }) => {
      // The read is this person's authorization, and it names the Channel's Instances.
      const payload = await readChannel(channelId, userId, "agent-presence");
      if (!payload) return;
      const instances = decodeChannelSnapshot(payload.channel).presence?.instances;
      const owners = new Set([...(instances?.values() ?? [])].map((instance) => instance.registration.ownerUserId));
      // Reuse this authorized read to start live output immediately without a second PG roundtrip,
      // even when the Channel currently has 0 Agents (so Human cursors & live drafts replay too).
      if (grantLiveWatch && payload.channel.spaceId) {
        grantLiveWatch({
          spaceId: payload.channel.spaceId,
          instanceOwnerUserIds: [...owners].slice(0, LIVE_WATCH_OWNER_CELLS),
          canWrite: payload.canWrite === true,
        });
      }
      if (!instances?.size) return;
      // A reading lasts fifteen minutes and an idle Agent reads none, so its
      // card would show no 5h/1w usage. The person looking is the event that
      // needs one: ask its machine now, and the reading reaches the card when
      // the probe lands (onRegistrationQuotaChange).
      if ([...instances.values()].some((instance) => !hasCurrentQuotaReading(instance.usage))) {
        const refresh = Promise.resolve()
          .then(() => (options.refreshChannelQuota ?? ((input) => refreshChannelRoutingQuota(env, input)))(
            { channelId, actorUserId: userId }))
          .catch((error: unknown) => console.warn("Quota refresh for an opened Channel failed", {
            errorCode: error instanceof Error ? error.name : "unknown",
          }));
        options.scheduleBackground?.(refresh);
      }
      // The Channel's Instances as the database answers them, ahead of what their connections say.
      const records = (payload.channel.instanceRecords ?? []).map(parseInstanceRecord);
      if (records.length > 0) send({ type: "instance_records", records });
      // Each owner's cell is shown as it answers: one that is slow holds back no other's Agents.
      await Promise.all([...owners].map(async (owner) => {
        for (const snapshot of await liveChannelAgents(owner, channelId)) {
          // Only an Instance the Channel's read names is shown, as a live overlay shows only those.
          if (!instances.has(presenceInstanceId(snapshot.instanceId))) continue;
          const activity = liveAgentSnapshotActivity(snapshot);
          if (activity) send({ type: "instance_activity", activities: [activity] });
          send(liveAgentSnapshotCard(snapshot, channelInstanceQuota(payload.channel, snapshot.instanceId)));
        }
      }));
    },
    liveOutput: {
      authorizeWatch: async ({ userId, channelId }) => {
        // The read a focus makes: it is this person's authorization, and it names the Channel's Instances.
        const payload = await readChannel(channelId, userId, "live-output");
        const spaceId = payload?.channel.spaceId;
        if (!payload || !spaceId) return undefined;
        const owners = new Set<string>();
        for (const instance of decodeChannelSnapshot(payload.channel).presence?.instances.values() ?? []) {
          if (owners.size < LIVE_WATCH_OWNER_CELLS) owners.add(instance.registration.ownerUserId);
        }
        return { spaceId, instanceOwnerUserIds: [...owners], canWrite: payload.canWrite === true };
      },
      registerWatch: (watch, instanceOwnerUserIds) => {
        if (!env.RELAY_RUNTIME || instanceOwnerUserIds.length === 0) return;
        background(toOtherCells("Live output watch", { humans: [], instanceOwners: instanceOwnerUserIds },
          RUNTIME_CHANNEL_LIVE_WATCH_URL, watch).catch((error: unknown) => {
          // The watch stands in this cell; the others learn of it when it is renewed.
          console.warn("Live output watch did not reach every cell", {
            errorCode: error instanceof Error ? error.name : "unknown",
          });
        }));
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
      // Who may see a Channel of this Space may have changed: read it again.
      const forgotten = audiences.forgetSpace(spaceId).catch((error: unknown) => {
        console.warn("Presence audiences of a changed Space could not be forgotten", {
          errorCode: error instanceof Error ? error.name : "unknown",
        });
      });
      options.scheduleBackground?.(forgotten);
    },
    onAgentPresenceChange: async ({
      reason, session, status: reportedStatus, deliver, deliverAgentPresence, deliverPresenceChannel, machineReachable,
    }) => {
      // An open Instance socket on an unreachable machine is shown offline,
      // whatever it last reported; nothing sent to it would be acted on.
      const shown = (
        live: Readonly<AgentInstanceRuntimeSession>,
        status: AgentStatus | undefined,
      ): { status?: AgentStatus; offlineReason?: AgentInstanceOfflineReason } =>
        machineReachable && !machineReachable(live)
          ? { status: "offline", offlineReason: "machine_offline" }
          : { status };
      const { status, offlineReason } = reason === "disconnect"
        ? { status: reportedStatus, offlineReason: undefined }
        : shown(session, reportedStatus);
      const ownerUserId = session.principal.ownerUserId;
      const instanceId = session.run.instanceId;
      // What the Instance is, as the database last answered, then what it is
      // doing now. Both go ahead of the legacy card: a modern reader places the
      // Instance from the record and never from the card.
      const activity = reason === "disconnect" ? undefined : instanceActivityOf(session);
      const factsOf = (record: InstanceRecord | undefined): HumanServerMessage[] => [
        ...(record ? [{ type: "instance_records" as const, records: [record] }] : []),
        ...(activity ? [{ type: "instance_activity" as const, activities: [activity] }] : []),
      ];
      const known = reason === "update" ? await audiences.audience(session.run.instanceId) : undefined;
      if (reason === "disconnect") await audiences.forget(session.run.instanceId);
      if (known && known.channelId === session.run.channelId && Date.now() - known.readAt < PRESENCE_AUDIENCE_TTL_MS) {
        // A status report: the card alone carries it, and every viewer's
        // client patches its Channel from the card. Who views is read now;
        // a read that fails reaches only the owner.
        const viewers = await readViewers(session.run.channelId).catch((error: unknown) => {
          console.warn("Agent presence viewers could not be read", { errorCode: error instanceof Error ? error.name : "unknown" });
          return [] as readonly string[];
        });
        const { quota: accountQuota, read } = await audienceQuota(session.run.instanceId, known, session);
        // A held reading went out when it was read; only a new read is news.
        if (read && known.registration) publishQuota(ownerUserId, known.registration, accountQuota, deliver);
        const card = humanEnhancedPresenceFrame(session, status, offlineReason, accountQuota);
        const record = instanceRecords.get(instanceId);
        const facts = factsOf(record);
        const recipients: ChannelAgentPresenceRecipient[] = [];
        for (const userId of new Set([ownerUserId, ...viewers])) {
          for (const frame of facts) deliver(userId, frame);
          deliverAgentPresence(userId, session.run.channelId, card, undefined);
          recipients.push({ userId, digest: true, card: true, channel: false, immediate: [] });
        }
        scheduleAgentPresenceAcrossCells({
          env, scheduleBackground: options.scheduleBackground, runtimeSelf: options.runtimeSelf,
          channelId: session.run.channelId, reason, card: card.agent, recipients,
          ...(record ? { records: [record] } : {}), ...(activity ? { activities: [activity] } : {}),
        });
        return;
      }
      const live = liveAgentFanout.sessions().filter(candidate => candidate.run.instanceId !== session.run.instanceId);
      // The read answers for this Instance exactly, as it stands after the
      // change that called: live, resting, or ended.
      const payload = await readChannel(session.run.channelId, session.principal.ownerUserId, "agent-presence",
        session.principal.spaceId, [instanceId]);
      const answered = payload?.channel.instanceRecords?.find((entry) => entry.id === instanceId);
      const read = answered ? parseInstanceRecord(answered) : undefined;
      const record = reason === "disconnect" ? read
        : read ? instanceRecords.remember(read) : instanceRecords.get(instanceId);
      if (reason === "disconnect") instanceRecords.forget(instanceId);
      const facts = factsOf(record);
      for (const frame of facts) deliver(ownerUserId, frame);
      const accountQuota = payload ? channelInstanceQuota(payload.channel, session.run.instanceId) : undefined;
      const overlayLiveChannel = (channel: SerializedChannel, channelId: string) => {
        let snapshot = decodeChannelSnapshot(channel);
        for (const liveSession of live) {
          if (liveSession.run.channelId !== channelId || !snapshot.presence?.instances.has(presenceInstanceId(liveSession.run.instanceId))) continue;
          snapshot = overlayAgentPresenceSnapshot(snapshot, { reason: "update", session: liveSession,
            ...shown(liveSession, liveSession.run.instanceStatus) });
        }
        return encodeChannelSnapshot(snapshot);
      };
      const registration = payload && decodeChannelSnapshot(payload.channel).presence?.instances
        .get(presenceInstanceId(session.run.instanceId))?.registration;
      // This read is the registration's current reading; the owner's other Agents under it take it too.
      if (registration) {
        await audiences.rememberQuota(registration, accountQuota);
        publishQuota(ownerUserId, registration, accountQuota, deliver);
      }
      const remoteRecipients: ChannelAgentPresenceRecipient[] = [];
      const remember = (recipient: ChannelAgentPresenceRecipient) => {
        remoteRecipients.push(recipient);
      };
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
          metadata: {
            reason: "websocket_closed",
            instanceId: session.run.instanceId,
          },
          timestamp: new Date().toISOString(),
        },
      } : undefined;
      if (reason === "disconnect" && lifecycle && observable) {
        // Always notify the owner even when Authority channel read fails (socket already gone).
        deliver(ownerUserId, lifecycle);
        deliver(ownerUserId, observable);
        remember({ userId: ownerUserId, digest: false, card: false, channel: false,
          immediate: ["lifecycle", "observable"] });
      }
      // Room parity: Human UIs patch Agents quota chips (Grok 1mo, Codex 5h/1w, …)
      // from enhanced_presence. LiveAgentInstanceFanout only delivers that frame
      // to peer Agent Instances — never to Human sockets — so Authority-active product
      // must rebroadcast it here. Prefer owner delivery even when get-channel fails
      // so usage meters are not gated on durable channel reads.
      const enhancedPresence = reason === "disconnect"
        ? undefined
        : humanEnhancedPresenceFrame(session, status, offlineReason, accountQuota);
      // A status or activity report is the frequent case, from every working
      // Agent: sockets showing this conversation get it at once, every other
      // socket that takes digests gets the card once a second. Joins and
      // leaves stay immediate everywhere.
      if (enhancedPresence) {
        if (reason === "update") {
          deliverAgentPresence(ownerUserId, session.run.channelId, enhancedPresence, undefined);
          remember({ userId: ownerUserId, digest: true, card: true, channel: false, immediate: [] });
        } else {
          deliver(ownerUserId, enhancedPresence);
          remember({ userId: ownerUserId, digest: false, card: true, channel: false, immediate: [] });
        }
      }
      const fanOut = (channel: SerializedChannel | undefined) => {
        scheduleAgentPresenceAcrossCells({
          env, scheduleBackground: options.scheduleBackground, runtimeSelf: options.runtimeSelf,
          channelId: session.run.channelId, reason, card: enhancedPresence?.agent, channel,
          lifecycle, observable, recipients: remoteRecipients,
          ...(record ? { records: [record] } : {}), ...(activity ? { activities: [activity] } : {}),
        });
      };
      if (!payload) {
        fanOut(undefined);
        return;
      }
      payload.channel = overlayAgentPresenceOnChannel(payload.channel, {
        reason,
        session,
        status,
        ...(offlineReason ? { offlineReason } : {}),
      });
      payload.channel = overlayLiveChannel(payload.channel, session.run.channelId);
      const humanMemberIds = humanMemberIdsForChannel(
        payload.channel,
        payload.openChannelHumanMemberIdsBySpace,
      );
      if (reason !== "disconnect") {
        await audiences.remember(session.run.instanceId, {
          channelId: session.run.channelId, spaceId: payload.channel.spaceId, readAt: Date.now(),
          ...(registration ? { registration } : {}), quotaCheckedThrough: reportedQuotaAt(session),
        });
      }
      // This cell knows the Channel's Agents, not where its people are: the
      // snapshot says it speaks for the Agents alone.
      const channel = channelForSharedPresenceFanout(payload.channel);
      for (const userId of visibleHumanUserIds(humanMemberIds)) {
        // Owner already received enhanced_presence above; still send to other
        // channel human members so Agents chips stay live for everyone present.
        const card = enhancedPresence && userId !== ownerUserId ? enhancedPresence : undefined;
        if (userId !== ownerUserId) for (const frame of facts) deliver(userId, frame);
        if (reason === "update") {
          deliverAgentPresence(userId, session.run.channelId, card, { type: "channel_updated", channel });
          remember({ userId, digest: true, card: Boolean(card), channel: true, immediate: [] });
        } else {
          if (card) deliver(userId, card);
          deliverPresenceChannel(userId, { type: "channel_updated", channel });
          const immediate: Array<"lifecycle" | "observable"> = [];
          if (reason === "disconnect" && userId !== ownerUserId && lifecycle) {
            // Owner already notified above; fan out to other channel members.
            deliver(userId, lifecycle);
            immediate.push("lifecycle");
          }
          remember({ userId, digest: false, card: Boolean(card), channel: true, immediate });
        }
      }
      fanOut(channel);
    },
  };
}

const PRESENCE_QUOTA_TTL_MS = 60_000;

/** Owners' cells one watch is registered with; a Channel with Instances of more owners shows the first. */
const LIVE_WATCH_OWNER_CELLS = 32;

/** How long a focused Channel waits on one owner's cell, response body included. */
const FOCUSED_CHANNEL_AGENTS_READ_TIMEOUT_MS = 1_000;

/**
 * What a live connection says its Instance is doing now, at the connection's
 * revision. Empty fields clear what an earlier report showed.
 */
function instanceActivityOf(session: Readonly<AgentInstanceRuntimeSession>): InstanceActivity | undefined {
  const version = session.run.connectionVersion;
  if (version === undefined) return undefined;
  return liveAgentSnapshotActivity({ ...session.run, presentation: session.presentation,
    revision: { version, sequence: session.run.presenceSequence ?? 0 } });
}

/** When the Instance's own provider reading was taken, if it reported one. */
function reportedQuotaAt(session: Readonly<AgentInstanceRuntimeSession>): number {
  const at = Date.parse(session.presentation?.usage?.quotaObservedAt ?? "");
  return Number.isFinite(at) ? at : Number.NEGATIVE_INFINITY;
}

/**
 * The other viewers' sockets live in their own cells. The local sockets were
 * already told; this reaches each other viewer's cell with only what that
 * viewer is owed, and never this one. A missing runtime binding (tests) does
 * nothing. Failure here must not fail the Agent's own presence report.
 */
function scheduleAgentPresenceAcrossCells(input: {
  env: Env;
  scheduleBackground?: (task: Promise<unknown>) => void;
  runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> };
  channelId: string;
  reason: "connect" | "update" | "disconnect";
  card?: SerializedAgent;
  channel?: SerializedChannel;
  lifecycle?: HumanServerMessage;
  observable?: HumanServerMessage;
  records?: InstanceRecord[];
  activities?: InstanceActivity[];
  recipients: ChannelAgentPresenceRecipient[];
}): void {
  if (!input.env.RELAY_RUNTIME || input.recipients.length === 0) return;
  // Each viewer's cell is told only what that viewer is owed.
  const bodies = new Map<string, string>();
  for (const recipient of input.recipients) {
    const body = channelAgentPresenceDeliveryBody({
      channelId: input.channelId,
      reason: input.reason,
      ...(input.card ? { card: input.card } : {}),
      ...(input.channel ? { channel: input.channel } : {}),
      ...(input.lifecycle ? { lifecycle: input.lifecycle } : {}),
      ...(input.observable ? { observable: input.observable } : {}),
      ...(input.records ? { records: input.records } : {}),
      ...(input.activities ? { activities: input.activities } : {}),
      recipients: [recipient],
    });
    if (body) bodies.set(recipient.userId, body);
  }
  const self = input.runtimeSelf
    ? { cellName: input.runtimeSelf.cellName(), fetch: (request: Request) => input.runtimeSelf!.fetch(request) }
    : undefined;
  const task = deliverToAudience({
    env: input.env, label: "Agent presence", reason: input.reason, audience: { humans: [...bodies.keys()] },
    ...(self ? { self, skipSelf: true } : {}),
    request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_AGENT_PRESENCE_URL, bodies.get(share.owner)!),
  }).catch((error: unknown) => {
    console.error("Agent presence cross-cell delivery failed", error);
  });
  if (input.scheduleBackground) input.scheduleBackground(task);
  else void task;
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
      return {
        ...(result.value ? { value: result.value } : {}),
        ...(result.error ? { error: result.error } : {}),
        ...(result.interruptedTurn ? { interruptedTurn: true } : {}),
        ...(result.queued ? { queued: true } : {}),
        ...(result.interruptOutcome ? { interruptOutcome: result.interruptOutcome } : {}),
        ...(result.executionId ? { executionId: result.executionId } : {}),
      };
    },
    connected(session, deliver) {
      fanout.connected(session, deliver);
    },
    disconnected(session) {
      fanout.disconnected(session);
    },
  };
}

interface LiveAgentTarget {
  session: Readonly<AgentInstanceRuntimeSession>;
  deliver(message: AgentInstanceServerMessage): Promise<void>;
}

/** Same-DO, same-owner/channel live fanout. It owns no durable or Authority state. */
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
    const sender = this.targets.get(session.run.instanceId);
    // A reconnect or disconnect already replaced this session in the live map
    // while an in-flight signal still held the old session (XMATRIX-HUB-7P).
    // That is the caller's stale binding, not a Hub session failure.
    if (sender?.session !== session) {
      throw new RuntimeClientOperationError("agent_delivery_binding_stale");
    }
    const outbound = liveAgentSignalMessage(session, message);
    if (!outbound) return;
    const recipients = [...this.targets.values()].filter(({ session: candidate }) =>
      candidate !== session &&
      candidate.principal.ownerUserId === session.principal.ownerUserId &&
      candidate.principal.channelId === session.principal.channelId
    );
    // Best-effort live fanout: a peer that cannot be reached is that peer's
    // state, never the sender's failure.
    await Promise.all(recipients.map(async (recipient) => {
      try {
        await recipient.deliver(outbound);
      } catch (error) {
        const instanceId = recipient.session.run.instanceId;
        if (error instanceof RuntimeClientOperationError && error.failure.code === "agent_delivery_binding_stale") {
          // Its transport gave the socket up without releasing the binding,
          // which the rejection has already reported; nothing can reach it again.
          if (this.targets.get(instanceId) === recipient) this.targets.delete(instanceId);
          return;
        }
        // A socket that refused the frame is closing; its close releases the binding.
        console.warn("Agent Instance live signal was not delivered", { instanceId, ...runtimeFailureOrigin(error) });
      }
    }));
  }
}

/**
 * Room-parity Human frame: full live Agent card including usage/quota meters.
 * Built from session.presentation (already merged by AgentInstanceRuntimeTransport
 * before onAgentPresenceChange runs).
 */
function humanEnhancedPresenceFrame(
  session: Readonly<AgentInstanceRuntimeSession>,
  status: AgentStatus | undefined,
  offlineReason: AgentInstanceOfflineReason | undefined,
  accountQuota: LlmUsage | undefined,
): Extract<HumanServerMessage, { type: "enhanced_presence" }> {
  return agentPresenceCard(session, {
    ...(status ? { status } : {}), ...(offlineReason ? { offlineReason } : {}),
    ...(accountQuota ? { registrationQuota: accountQuota } : {}), executionKey: session.principal.executionKey,
  });
}

function liveAgentSignalMessage(
  session: Readonly<AgentInstanceRuntimeSession>,
  message: AgentInstanceRuntimeSignal,
): AgentInstanceServerMessage | undefined {
  if (message.type === "presence_update") {
    const presentation = mergeAgentInstancePresentation(session.presentation, message);
    return {
      type: "enhanced_presence",
      agent: {
        ...serializeAgentFromSession(
          session,
          presentation,
          message.status ?? session.run.instanceStatus,
        ),
        status: message.status ?? session.run.instanceStatus,
      },
    };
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
    // Room channelVisibleEventPayload: force this session's instance identity
    // onto the published payload so Human subscribers see channelInstanceId.
    const enrichedPayload = enrichAgentEventPayload(session, message.channelId, message.payload);
    return {
      type: "observable_event",
      event: {
        id: typeof message.eventId === "string" && message.eventId.trim() && message.eventId.length <= 160
          ? message.eventId.trim()
          : crypto.randomUUID(),
        type: "event_published",
        workspaceUserId: session.principal.ownerUserId,
        agentId: session.principal.agentId,
        agentName: session.principal.agentName,
        channelId: message.channelId,
        metadata: { eventType: message.eventType, payload: enrichedPayload },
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
        try {
          dataset.writeDataPoint(event);
        } catch {
          // Analytics is best-effort; Runtime never persists observability to Authority.
        }
      },
    };
  }
  return { writeDataPoint() {} };
}

/** Agent sockets read Channel history from PostgreSQL as the Agent. */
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
    const rawContentRevision = payload.contentAuthority?.contentRevision;
    const contentRevision = typeof rawContentRevision === "number" &&
      Number.isSafeInteger(rawContentRevision) && rawContentRevision >= 0
      ? rawContentRevision
      : undefined;
    return {
      messages,
      headSequence: Math.max(0, typeof payload.historyHeadSequence === "number"
        ? payload.historyHeadSequence
        : headFromMessages),
      ackedSequence: Math.max(0, Number(payload.principalAckedSequence) || 0),
      ...(contentRevision !== undefined ? { contentRevision } : {}),
    };
  };
}

/** Agent sockets catch up in-place edits at or below their waterline from PostgreSQL. */
export function postgresAgentChannelEditedSince(env: Env): ReadAgentChannelEditedSince {
  return async ({ agentId, channelId, editedAfter, maxSequence, limit, snapshotFromSequence, editedVersions, afterEditedAt, afterSequence }) => {
    const payload = await channelEditedMessagesSinceAs(env, {
      channelId,
      editedAfter,
      maxSequence,
      limit,
      ...(snapshotFromSequence !== undefined ? { snapshotFromSequence } : {}),
      ...(editedVersions !== undefined ? { editedVersions } : {}),
      ...(afterEditedAt !== undefined ? { afterEditedAt } : {}),
      ...(afterSequence !== undefined ? { afterSequence } : {}),
      principal: { kind: "agent", id: agentId },
    });
    return {
      entries: payload.entries.map((entry) => ({
        message: withPresentableSender(entry.message as unknown as ChannelMessage),
        notifyAgentsMaxVersion: entry.notifyAgentsMaxVersion,
        notifyMentionScope: entry.notifyMentionScope,
        notifyingEdits: entry.notifyingEdits,
      })),
      hasMore: payload.hasMore,
      ...(payload.nextCursor ? { nextCursor: payload.nextCursor } : {}),
    };
  };
}

/** Agents read every sender with a kind, user id, label and email; older rows can lack some. */
function withPresentableSender(entry: ChannelMessage): ChannelMessage {
  const from = entry.from && typeof entry.from === "object" && !Array.isArray(entry.from)
    ? entry.from as unknown as Record<string, unknown>
    : {};
  const kind = typeof from.kind === "string" ? from.kind : "user";
  const userId = typeof from.userId === "string" && from.userId.trim()
    ? from.userId
    : (typeof from.identityId === "string" ? from.identityId.replace(/^user:/, "") : "unknown");
  const label = typeof from.label === "string" && from.label.trim()
    ? from.label
    : (typeof from.name === "string" && from.name.trim() ? from.name : userId);
  const email = typeof from.email === "string" && from.email.trim()
    ? from.email
    : `${userId}@xmatrix.local`;
  return { ...entry, from: { ...from, kind, userId, label, email } } as ChannelMessage;
}

function enrichAgentEventPayload(
  session: Readonly<AgentInstanceRuntimeSession>,
  channelId: string,
  payload: unknown,
): Record<string, unknown> {
  const record = payload && typeof payload === "object" && !Array.isArray(payload)
    ? { ...(payload as Record<string, unknown>) }
    : {};
  const agentRaw = record.agent;
  const agentRecord = agentRaw && typeof agentRaw === "object" && !Array.isArray(agentRaw)
    ? { ...(agentRaw as Record<string, unknown>) }
    : {};
  const channelInstanceId = session.run.channelInstanceId || "1";
  return {
    ...record,
    channelId,
    agent: {
      ...agentRecord,
      id: session.principal.agentId,
      name: session.principal.agentName,
      instanceId: session.run.instanceId,
      channelInstanceId,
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

/** Whether a presented usage carries a registration reading still in force
 * that needs no new read. A usage-limit hold (`exhausted`) waits for a read
 * to tell what was used up, so a person opening the Channel asks for one. */
function hasCurrentQuotaReading(usage: LlmUsage | undefined): boolean {
  return usage?.quotaState === "observed";
}
