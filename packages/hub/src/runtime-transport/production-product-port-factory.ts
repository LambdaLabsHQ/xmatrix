import { readOwnerRegistrationQuotaState, readRegistrationQuotaState, registrationQuotaKey, type RegistrationQuotaReading } from "@xmatrix/db";
import {
  decodeChannelSnapshot, encodeChannelSnapshot, parseInstanceRecord, presenceInstanceId, withRegistrationQuota,
  type AgentInstanceOfflineReason, type AgentRegistrationKey, type AgentStatus, type ChannelMessage,
  type InstanceActivity, type InstanceRecord, type LlmUsage, type SerializedAgent, type SerializedChannel,
} from "@xmatrix/protocol";
import {
  buildLiveAgentSignalMessageJson, dedupeCappedOwnersMbt, hasCurrentQuotaReadingMbt,
  isSupportedRuntimeSignalTypeMbt, normalizeAgentChannelHistoryJson, normalizeControlResultJson,
  normalizeEditedSinceEntriesJson, planAudienceQuotaDecisionMbt, planDisconnectPresenceJson,
  planFastPresenceRecipientsJson, planFullPresenceRecipientsJson, resolvePresenceShownStatusMbt,
} from "#mbt/runtime_transport_tail";
import { channelInstanceQuota } from "../registration-quota-presentation";
import { refreshChannelRoutingQuota, runtimeDirectory } from "../runtime";
import { deliverQuotaWakes } from "../quota-waits";
import type { AgentInstanceServerMessage } from "@xmatrix/protocol/connections/agent-instance";
import type { HumanServerMessage } from "@xmatrix/protocol/connections/human";
import type { Env } from "../types";
import { PostgresAgentInstancePort, type AgentInstanceRuntimeSignalsPort, type PostgresAgentInstancePortDependencies } from "./postgres-agent-instance-port";
import {
  AgentInstanceControlResultWaiterRegistry, AgentInstanceRuntimeSignalRouter,
  type AgentInstanceRuntimeFanout, type AgentInstanceRuntimeSignal, type RuntimeAnalyticsSink,
} from "./agent-instance-runtime-signals";
import type { AgentInstanceRuntimeSession } from "./agent-instance-port";
import { mergeAgentInstancePresentation } from "./agent-instance-presentation";
import { agentPresenceCard, overlayAgentPresenceOnChannel, overlayAgentPresenceSnapshot, serializeAgentFromSession } from "./agent-instance-live-presentation";
import { AgentChannelHistory, type ReadAgentChannelEditedSince, type ReadAgentChannelHistory } from "./agent-channel-history";
import { PostgresHumanPort } from "./postgres-human-port";
import type { AgentInstanceRuntime } from "./agent-instance-run-query";
import { humanFanoutChannelReader, type HumanFanoutChannelReader } from "./human-presence-fanout";
import { InstanceRecordCache } from "./instance-record-cache";
import { channelForSharedPresenceFanout, humanMemberIdsForChannel, visibleHumanUserIds } from "./human-live-presence";
import { postgresDocumentWindows, postgresMessageLiveRecipientUserIds, withPostgresMessageRequestScope } from "../postgres-message-authority";
import { PostgresMachineDaemonPort } from "./postgres-machine-daemon-port";
import type { RelayRuntimeLiveOutputPort, RelayRuntimeProductPortFactory } from "./relay-runtime-product-adapter";
import { channelEditedMessagesSinceAs, channelHistoryAs, type RuntimeMessages } from "./runtime-messages";
import { channelAgentPresenceDeliveryBody, type ChannelAgentPresenceRecipient } from "./channel-agent-presence-delivery";
import { deliverToAudience, runAsRuntimeCell, RUNTIME_CHANNEL_AGENT_PRESENCE_URL, runtimeJsonRequest, type RuntimeAudience } from "./runtime-principal-delivery";
import { RuntimeClientOperationError, runtimeFailureOrigin } from "./runtime-operation-failure";
import { liveAgentSnapshotActivity, liveAgentSnapshotCard, loadLiveAgentPresenceFromRuntime, type LiveAgentSessionSnapshot } from "./agent-presence-snapshot";
import { relayRuntimeOwnerCellName } from "./runtime-cell-locator";
import { InstanceLiveOutbox, RUNTIME_CHANNEL_LIVE_WATCH_URL, RUNTIME_INSTANCE_LIVE_URL } from "./live-output-delivery";
import { relayRuntimeCellNamed } from "../relay-authority-locator";
import { PRESENCE_AUDIENCE_TTL_MS, PresenceAudiences, type PresenceAudience, type PresenceStorage } from "./presence-audiences";
import { readAgentWaitingResolution } from "./working-presence-waiting";
import { shieldJson, unshieldValue } from "../mbt-json";

const PRESENCE_QUOTA_TTL_MS = 60_000;
const LIVE_WATCH_OWNER_CELLS = 32;
const FOCUSED_CHANNEL_AGENTS_READ_TIMEOUT_MS = 1_000;
const CHANNEL_VIEWERS_CACHE_TTL_MS = 30_000;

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
  const readViewers = options.readViewers ?? ((channelId: string) => withPostgresMessageRequestScope(env, (s) => postgresMessageLiveRecipientUserIds(env, channelId, s)));
  const readHistory = options.readHistory ?? postgresAgentChannelHistory(env);
  const readEditedSince = options.readEditedSince ?? postgresAgentChannelEditedSince(env);
  const controlWaiters = new AgentInstanceControlResultWaiterRegistry();
  const liveAgentFanout = new LiveAgentInstanceFanout();
  const instanceRecords = new InstanceRecordCache();
  const signals = createSignalPort(new AgentInstanceRuntimeSignalRouter(analytics, liveAgentFanout, controlWaiters), liveAgentFanout, controlWaiters);
  const readOwnerQuota = options.readOwnerQuota ?? ((ownerUserId: string) => readOwnerRegistrationQuotaState(runtimeDirectory(env), ownerUserId, crypto.randomUUID()));
  const publishedQuotaReadings = new Map<string, string>();
  const publishQuota = (userId: string, registration: AgentRegistrationKey, quota: LlmUsage | undefined, deliver: (u: string, m: HumanServerMessage) => boolean) => {
    const key = `${userId}\n${registrationQuotaKey(registration)}`;
    const usage = withRegistrationQuota(undefined, quota);
    const digest = JSON.stringify(usage);
    if (publishedQuotaReadings.get(key) === digest) return;
    if (publishedQuotaReadings.size >= 512) publishedQuotaReadings.delete(publishedQuotaReadings.keys().next().value!);
    publishedQuotaReadings.set(key, digest);
    deliver(userId, { type: "registration_quota", registration, usage });
  };
  const readQuota = options.readQuota ?? (async (reg: AgentRegistrationKey) =>
    (await readRegistrationQuotaState(runtimeDirectory(env), [reg], crypto.randomUUID())).get(registrationQuotaKey(reg)));
  const audiences = new PresenceAudiences(options.storage);
  const audienceQuota = async (instanceId: string, audience: PresenceAudience, session: Readonly<AgentInstanceRuntimeSession>) => {
    const held = audience.registration ? await audiences.quota(audience.registration) : undefined;
    const reported = reportedQuotaAt(session);
    const decision = planAudienceQuotaDecisionMbt(
      Boolean(audience.registration), Boolean(held), reported, audience.quotaCheckedThrough, held?.readAt ?? 0, Date.now(), PRESENCE_QUOTA_TTL_MS,
    );
    if (decision === "no_registration") return { quota: undefined, read: false };
    if (decision === "use_held") return { quota: held!.quota, read: false };
    let quota: LlmUsage | undefined;
    try { quota = await readQuota(audience.registration!); } catch { return { quota: held?.quota, read: false }; }
    await audiences.rememberQuota(audience.registration!, quota);
    if (reported > audience.quotaCheckedThrough) await audiences.remember(instanceId, { ...audience, quotaCheckedThrough: reported });
    return { quota, read: true };
  };

  const runtimeSelf = options.runtimeSelf;
  const liveChannelAgents = async (ownerUserId: string, channelId: string): Promise<LiveAgentSessionSnapshot[]> => {
    const cell = relayRuntimeOwnerCellName(ownerUserId);
    const runtime = !cell ? undefined : runtimeSelf?.cellName() === cell ? runtimeSelf : env.RELAY_RUNTIME ? relayRuntimeCellNamed(env, cell) : undefined;
    if (!runtime) return [];
    return loadLiveAgentPresenceFromRuntime(runtime, "https://relay-runtime/", { channelId }, FOCUSED_CHANNEL_AGENTS_READ_TIMEOUT_MS)
      .catch((e: unknown) => { console.warn("Live Agent presence of a focused Channel could not be read", { errorCode: e instanceof Error ? e.name : "unknown" }); return []; });
  };
  const background = (task: Promise<unknown>) => { if (options.scheduleBackground) options.scheduleBackground(task); else void task; };
  const toOtherCells = (label: string, audience: RuntimeAudience, url: string, body: unknown) => deliverToAudience({
    env, label, audience,
    ...(runtimeSelf ? { self: { cellName: runtimeSelf.cellName(), fetch: (r: Request) => runtimeSelf.fetch(r) }, skipSelf: true } : {}),
    request: () => runtimeJsonRequest(url, body),
  });
  const liveOutbox = new InstanceLiveOutbox((u, b) => toOtherCells("Live output", { humans: [u] }, RUNTIME_INSTANCE_LIVE_URL, b), background);
  const channelViewersCache = new Map<string, { viewers: readonly string[]; readAt: number }>();
  const resolveChannelViewers = async (channelId: string): Promise<readonly string[]> => {
    const now = Date.now();
    const cached = channelViewersCache.get(channelId);
    if (cached && now - cached.readAt < CHANNEL_VIEWERS_CACHE_TTL_MS) return cached.viewers;
    const viewers = await readViewers(channelId).catch(() => cached?.viewers ?? []);
    if (channelViewersCache.size >= 256 && !channelViewersCache.has(channelId)) channelViewersCache.delete(channelViewersCache.keys().next().value!);
    channelViewersCache.set(channelId, { viewers, readAt: now });
    return viewers;
  };
  const inCell = <Port extends object>(port: Port): Port => runtimeSelf ? new Proxy(port, {
    get(target, prop, recv) {
      const value: unknown = Reflect.get(target, prop, recv);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => runAsRuntimeCell(
        { cellName: runtimeSelf.cellName(), fetch: (r) => runtimeSelf.fetch(r) },
        () => (value as (...v: unknown[]) => unknown).apply(target, args),
      );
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
          (scope) => postgresDocumentWindows(env, { channelId, principal: { kind: "agent", id: agentId }, messageIds }, scope)),
        readEditedSince, serializeAgent: serializeAgentFromSession,
      }),
      signals,
      ...(options.scheduleBackground ? { scheduleBackground: options.scheduleBackground } : {}),
      ...(options.runtimeSelf ? { runtimeSelf: options.runtimeSelf } : {}),
      ...(options.runtime ? { runtime: options.runtime } : {}),
      ...(options.messages ? { messages: options.messages } : {}),
      ...(options.agentInbox ? { agentInbox: options.agentInbox } : {}),
      instanceRecords,
    })),
    onRegistrationQuotaChange: async ({ ownerUserId, deliver }) => {
      const delivery = Promise.resolve().then(() => (options.deliverQuotaWakes ?? deliverQuotaWakes)(env, ownerUserId))
        .catch((e: unknown) => console.warn("Quota wait delivery after a probe failed", { errorCode: e instanceof Error ? e.name : "unknown" }));
      if (options.scheduleBackground) options.scheduleBackground(delivery);
      const readings = await readOwnerQuota(ownerUserId).catch((e: unknown) => {
        console.warn("Registration quota read after a probe failed", { errorCode: e instanceof Error ? e.name : "unknown" }); return [];
      });
      for (const { registration, usage } of readings) { await audiences.rememberQuota(registration, usage); publishQuota(ownerUserId, registration, usage, deliver); }
    },
    onChannelFocus: async ({ userId, channelId, send, grantLiveWatch }) => {
      const payload = await readChannel(channelId, userId, "agent-presence");
      if (!payload) return;
      const instances = decodeChannelSnapshot(payload.channel).presence?.instances;
      const allOwners = [...(instances?.values() ?? [])].map((inst) => inst.registration.ownerUserId);
      if (grantLiveWatch && payload.channel.spaceId) {
        grantLiveWatch({ spaceId: payload.channel.spaceId, instanceOwnerUserIds: dedupeCappedOwnersMbt(allOwners, LIVE_WATCH_OWNER_CELLS), canWrite: payload.canWrite === true });
      }
      if (!instances?.size) return;
      if ([...instances.values()].some((inst) => !hasCurrentQuotaReadingMbt(inst.usage?.quotaState ?? ""))) {
        const refresh = Promise.resolve()
          .then(() => (options.refreshChannelQuota ?? ((inp) => refreshChannelRoutingQuota(env, inp)))({ channelId, actorUserId: userId }))
          .catch((e: unknown) => console.warn("Quota refresh for an opened Channel failed", { errorCode: e instanceof Error ? e.name : "unknown" }));
        options.scheduleBackground?.(refresh);
      }
      const records = (payload.channel.instanceRecords ?? []).map(parseInstanceRecord);
      if (records.length > 0) send({ type: "instance_records", records });
      await Promise.all([...new Set(allOwners)].map(async (owner) => {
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
        if (!payload?.channel.spaceId) return undefined;
        const ownerIds = [...(decodeChannelSnapshot(payload.channel).presence?.instances.values() ?? [])].map((i) => i.registration.ownerUserId);
        return { spaceId: payload.channel.spaceId, instanceOwnerUserIds: dedupeCappedOwnersMbt(ownerIds, LIVE_WATCH_OWNER_CELLS), canWrite: payload.canWrite === true };
      },
      registerWatch: (watch, instanceOwnerUserIds) => {
        if (!env.RELAY_RUNTIME || instanceOwnerUserIds.length === 0) return;
        background(toOtherCells("Live output watch", { humans: [], instanceOwners: instanceOwnerUserIds }, RUNTIME_CHANNEL_LIVE_WATCH_URL, watch)
          .catch((e: unknown) => console.warn("Live output watch did not reach every cell", { errorCode: e instanceof Error ? e.name : "unknown" })));
      },
      inAnotherCell: (userId) => Boolean(env.RELAY_RUNTIME) && runtimeSelf !== undefined && runtimeSelf.cellName() !== relayRuntimeOwnerCellName(userId),
      deliverFrame: (userId, encodedFrame) => { liveOutbox.add(userId, encodedFrame); },
      deliverFramesImmediate: (userId, encodedFrames) => { liveOutbox.flushImmediate(userId, encodedFrames); },
      resolveChannelViewers,
      resolveAgentWaiting: options.resolveAgentWaiting ?? ((input) => readAgentWaitingResolution(env, input)),
    },
    onChannelCatalogChanged: (spaceId) => {
      channelViewersCache.clear();
      const forgotten = audiences.forgetSpace(spaceId).catch((e: unknown) => console.warn("Presence audiences of a changed Space could not be forgotten", { errorCode: e instanceof Error ? e.name : "unknown" }));
      options.scheduleBackground?.(forgotten);
    },
    onAgentPresenceChange: async ({ reason, session, status: reportedStatus, deliver, deliverAgentPresence, deliverPresenceChannel, machineReachable }) => {
      const shown = resolvePresenceShownStatusMbt(reason, reportedStatus ?? "", Boolean(machineReachable), machineReachable ? machineReachable(session) : true);
      const status = (shown.status || undefined) as AgentStatus | undefined;
      const offlineReason = (shown.offlineReason || undefined) as AgentInstanceOfflineReason | undefined;
      const ownerUserId = session.principal.ownerUserId;
      const instanceId = session.run.instanceId;
      const activity = reason === "disconnect" ? undefined : instanceActivityOf(session);
      const factsOf = (record: InstanceRecord | undefined): HumanServerMessage[] => [
        ...(record ? [{ type: "instance_records" as const, records: [record] }] : []),
        ...(activity ? [{ type: "instance_activity" as const, activities: [activity] }] : []),
      ];
      const known = reason === "update" ? await audiences.audience(instanceId) : undefined;
      if (reason === "disconnect") await audiences.forget(instanceId);
      if (known && known.channelId === session.run.channelId && Date.now() - known.readAt < PRESENCE_AUDIENCE_TTL_MS) {
        const viewers = await readViewers(session.run.channelId).catch((e: unknown) => {
          console.warn("Agent presence viewers could not be read", { errorCode: e instanceof Error ? e.name : "unknown" }); return [] as readonly string[];
        });
        const { quota: accountQuota, read } = await audienceQuota(instanceId, known, session);
        if (read && known.registration) publishQuota(ownerUserId, known.registration, accountQuota, deliver);
        const card = humanEnhancedPresenceFrame(session, status, offlineReason, accountQuota);
        const cachedRecord = instanceRecords.get(instanceId) ?? (known.record ? instanceRecords.remember(known.record) : undefined);
        const facts = factsOf(cachedRecord);
        const fastPlan = JSON.parse(planFastPresenceRecipientsJson(ownerUserId, viewers)) as { userIds: string[]; recipients: ChannelAgentPresenceRecipient[] };
        for (const userId of fastPlan.userIds) {
          for (const frame of facts) deliver(userId, frame);
          deliverAgentPresence(userId, session.run.channelId, card, undefined);
        }
        scheduleAgentPresenceAcrossCells({
          env, scheduleBackground: options.scheduleBackground, runtimeSelf: options.runtimeSelf, channelId: session.run.channelId,
          reason, card: card.agent, recipients: fastPlan.recipients, ...(cachedRecord ? { records: [cachedRecord] } : {}), ...(activity ? { activities: [activity] } : {}),
        });
        return;
      }

      const live = liveAgentFanout.sessions().filter((c) => c.run.instanceId !== instanceId);
      const payload = await readChannel(session.run.channelId, ownerUserId, "agent-presence", session.principal.spaceId, [instanceId]);
      const answered = payload?.channel.instanceRecords?.find((e) => e.id === instanceId);
      const read = answered ? parseInstanceRecord(answered) : undefined;
      const record = reason === "disconnect" ? read : read ? instanceRecords.remember(read) : instanceRecords.get(instanceId);
      if (reason === "disconnect") instanceRecords.forget(instanceId);
      const facts = factsOf(record);
      for (const frame of facts) deliver(ownerUserId, frame);
      const accountQuota = payload ? channelInstanceQuota(payload.channel, instanceId) : undefined;
      const registration = payload && decodeChannelSnapshot(payload.channel).presence?.instances.get(presenceInstanceId(instanceId))?.registration;
      if (registration) { await audiences.rememberQuota(registration, accountQuota); publishQuota(ownerUserId, registration, accountQuota, deliver); }

      const remoteRecipients: ChannelAgentPresenceRecipient[] = [];
      let lifecycle: HumanServerMessage | undefined;
      let observable: HumanServerMessage | undefined;
      if (reason === "disconnect") {
        const disc = JSON.parse(planDisconnectPresenceJson(
          crypto.randomUUID(), ownerUserId, session.principal.agentId, session.principal.agentName,
          session.run.channelId, instanceId, session.run.channelInstanceId ?? "", new Date().toISOString(),
        )) as { lifecycle: HumanServerMessage; observable: HumanServerMessage; ownerRecipient: ChannelAgentPresenceRecipient };
        lifecycle = disc.lifecycle; observable = disc.observable;
        deliver(ownerUserId, lifecycle); deliver(ownerUserId, observable);
        remoteRecipients.push(disc.ownerRecipient);
      }
      const enhancedPresence = reason === "disconnect" ? undefined : humanEnhancedPresenceFrame(session, status, offlineReason, accountQuota);
      if (enhancedPresence) {
        if (reason === "update") {
          deliverAgentPresence(ownerUserId, session.run.channelId, enhancedPresence, undefined);
          remoteRecipients.push({ userId: ownerUserId, digest: true, card: true, channel: false, immediate: [] });
        } else {
          deliver(ownerUserId, enhancedPresence);
          remoteRecipients.push({ userId: ownerUserId, digest: false, card: true, channel: false, immediate: [] });
        }
      }
      const fanOut = (channel: SerializedChannel | undefined) => scheduleAgentPresenceAcrossCells({
        env, scheduleBackground: options.scheduleBackground, runtimeSelf: options.runtimeSelf, channelId: session.run.channelId,
        reason, card: enhancedPresence?.agent, channel, lifecycle, observable, recipients: remoteRecipients,
        ...(record ? { records: [record] } : {}), ...(activity ? { activities: [activity] } : {}),
      });
      if (!payload) { fanOut(undefined); return; }

      payload.channel = overlayAgentPresenceOnChannel(payload.channel, { reason, session, status, ...(offlineReason ? { offlineReason } : {}) });
      let snapshot = decodeChannelSnapshot(payload.channel);
      for (const liveSession of live) {
        if (liveSession.run.channelId !== session.run.channelId || !snapshot.presence?.instances.has(presenceInstanceId(liveSession.run.instanceId))) continue;
        const ls = resolvePresenceShownStatusMbt("update", liveSession.run.instanceStatus ?? "", Boolean(machineReachable), machineReachable ? machineReachable(liveSession) : true);
        snapshot = overlayAgentPresenceSnapshot(snapshot, {
          reason: "update", session: liveSession, status: (ls.status || undefined) as AgentStatus | undefined,
          ...(ls.offlineReason ? { offlineReason: ls.offlineReason as AgentInstanceOfflineReason } : {}),
        });
      }
      payload.channel = encodeChannelSnapshot(snapshot);
      if (reason !== "disconnect") {
        await audiences.remember(instanceId, {
          channelId: session.run.channelId, spaceId: payload.channel.spaceId, readAt: Date.now(),
          ...(registration ? { registration } : {}), quotaCheckedThrough: reportedQuotaAt(session),
          ...(record ? { record } : {}),
        });
      }
      const channel = channelForSharedPresenceFanout(payload.channel);
      const fullPlan = JSON.parse(planFullPresenceRecipientsJson(
        [...visibleHumanUserIds(humanMemberIdsForChannel(payload.channel, payload.openChannelHumanMemberIdsBySpace))],
        ownerUserId, reason, Boolean(enhancedPresence), Boolean(lifecycle),
      )) as Array<{ userId: string; sendFacts: boolean; sendCard: boolean; sendLifecycle: boolean; isUpdate: boolean; recipient: ChannelAgentPresenceRecipient }>;
      for (const item of fullPlan) {
        const card = item.sendCard ? enhancedPresence : undefined;
        if (item.sendFacts) for (const frame of facts) deliver(item.userId, frame);
        if (item.isUpdate) deliverAgentPresence(item.userId, session.run.channelId, card, { type: "channel_updated", channel });
        else {
          if (card) deliver(item.userId, card);
          deliverPresenceChannel(item.userId, { type: "channel_updated", channel });
          if (item.sendLifecycle && lifecycle) deliver(item.userId, lifecycle);
        }
        remoteRecipients.push(item.recipient);
      }
      fanOut(channel);
    },
  };
}

function instanceActivityOf(session: Readonly<AgentInstanceRuntimeSession>): InstanceActivity | undefined {
  return session.run.connectionVersion === undefined ? undefined : liveAgentSnapshotActivity({
    ...session.run, presentation: session.presentation, revision: { version: session.run.connectionVersion, sequence: session.run.presenceSequence ?? 0 },
  });
}

function reportedQuotaAt(session: Readonly<AgentInstanceRuntimeSession>): number {
  const at = Date.parse(session.presentation?.usage?.quotaObservedAt ?? "");
  return Number.isFinite(at) ? at : Number.NEGATIVE_INFINITY;
}

function scheduleAgentPresenceAcrossCells(input: {
  env: Env; scheduleBackground?: (task: Promise<unknown>) => void;
  runtimeSelf?: { cellName: () => string; fetch(request: Request): Promise<Response> };
  channelId: string; reason: "connect" | "update" | "disconnect";
  card?: SerializedAgent; channel?: SerializedChannel; lifecycle?: HumanServerMessage; observable?: HumanServerMessage;
  records?: InstanceRecord[]; activities?: InstanceActivity[]; recipients: ChannelAgentPresenceRecipient[];
}): void {
  if (!input.env.RELAY_RUNTIME || input.recipients.length === 0) return;
  const bodies = new Map<string, string>();
  for (const recipient of input.recipients) {
    const body = channelAgentPresenceDeliveryBody({
      channelId: input.channelId, reason: input.reason,
      ...(input.card ? { card: input.card } : {}), ...(input.channel ? { channel: input.channel } : {}),
      ...(input.lifecycle ? { lifecycle: input.lifecycle } : {}), ...(input.observable ? { observable: input.observable } : {}),
      ...(input.records ? { records: input.records } : {}), ...(input.activities ? { activities: input.activities } : {}),
      recipients: [recipient],
    });
    if (body) bodies.set(recipient.userId, body);
  }
  const self = input.runtimeSelf ? { cellName: input.runtimeSelf.cellName(), fetch: (r: Request) => input.runtimeSelf!.fetch(r) } : undefined;
  const task = deliverToAudience({
    env: input.env, label: "Agent presence", reason: input.reason, audience: { humans: [...bodies.keys()] },
    ...(self ? { self, skipSelf: true } : {}),
    request: (share) => runtimeJsonRequest(RUNTIME_CHANNEL_AGENT_PRESENCE_URL, bodies.get(share.owner)!),
  }).catch((e: unknown) => { console.error("Agent presence cross-cell delivery failed", e); });
  if (input.scheduleBackground) input.scheduleBackground(task); else void task;
}

function createSignalPort(router: AgentInstanceRuntimeSignalRouter, fanout: LiveAgentInstanceFanout, controlWaiters: AgentInstanceControlResultWaiterRegistry): AgentInstanceRuntimeSignalsPort {
  return {
    async publish(session, message) {
      if (!isSupportedRuntimeSignalTypeMbt(message.type)) throw new Error(`Unsupported Agent Instance runtime signal: ${message.type}`);
      await router.route(session, message as AgentInstanceRuntimeSignal);
      return undefined;
    },
    async awaitControlResult(binding, timeoutMs) {
      const enc = shieldJson(await controlWaiters.register(binding, timeoutMs));
      return unshieldValue(JSON.parse(normalizeControlResultJson(enc.json)), enc.shielded);
    },
    connected: (session, deliver) => fanout.connected(session, deliver),
    disconnected: (session) => fanout.disconnected(session),
  };
}

class LiveAgentInstanceFanout implements AgentInstanceRuntimeFanout {
  private readonly targets = new Map<string, { session: Readonly<AgentInstanceRuntimeSession>; deliver(m: AgentInstanceServerMessage): Promise<void> }>();
  connected(session: Readonly<AgentInstanceRuntimeSession>, deliver: (m: AgentInstanceServerMessage) => Promise<void>) { this.targets.set(session.run.instanceId, { session, deliver }); }
  disconnected(session: Readonly<AgentInstanceRuntimeSession>) { if (this.targets.get(session.run.instanceId)?.session === session) this.targets.delete(session.run.instanceId); }
  sessions(): readonly Readonly<AgentInstanceRuntimeSession>[] { return [...this.targets.values()].map(({ session }) => session); }
  async publish(session: Readonly<AgentInstanceRuntimeSession>, message: AgentInstanceRuntimeSignal): Promise<void> {
    if (this.targets.get(session.run.instanceId)?.session !== session) throw new RuntimeClientOperationError("agent_delivery_binding_stale");
    const outbound = liveAgentSignalMessage(session, message);
    if (!outbound) return;
    const recipients = [...this.targets.values()].filter(({ session: c }) => c !== session && c.principal.ownerUserId === session.principal.ownerUserId && c.principal.channelId === session.principal.channelId);
    await Promise.all(recipients.map(async (recipient) => {
      try { await recipient.deliver(outbound); }
      catch (error) {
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
  session: Readonly<AgentInstanceRuntimeSession>, status: AgentStatus | undefined,
  offlineReason: AgentInstanceOfflineReason | undefined, accountQuota: LlmUsage | undefined,
): Extract<HumanServerMessage, { type: "enhanced_presence" }> {
  return agentPresenceCard(session, {
    ...(status ? { status } : {}), ...(offlineReason ? { offlineReason } : {}),
    ...(accountQuota ? { registrationQuota: accountQuota } : {}), executionKey: session.principal.executionKey,
  });
}

function liveAgentSignalMessage(session: Readonly<AgentInstanceRuntimeSession>, message: AgentInstanceRuntimeSignal): AgentInstanceServerMessage | undefined {
  if (message.type === "presence_update") {
    const presentation = mergeAgentInstancePresentation(session.presentation, message);
    return {
      type: "enhanced_presence",
      agent: { ...serializeAgentFromSession(session, presentation, message.status ?? session.run.instanceStatus), status: message.status ?? session.run.instanceStatus },
    };
  }
  const hasValidTs = message.type === "event_publish" && typeof message.timestamp === "string" && message.timestamp.length <= 64 && Number.isFinite(Date.parse(message.timestamp));
  const sEnc = shieldJson(session); const mEnc = shieldJson(message);
  return unshieldValue(JSON.parse(buildLiveAgentSignalMessageJson(sEnc.json, mEnc.json, new Date().toISOString(), crypto.randomUUID(), hasValidTs)) as AgentInstanceServerMessage | null, sEnc.shielded || mEnc.shielded) ?? undefined;
}

function analyticsSinkFromEnv(env: Env): RuntimeAnalyticsSink {
  const dataset = env.DIAGNOSTICS_AE;
  return dataset && typeof dataset.writeDataPoint === "function"
    ? { writeDataPoint(e) { try { dataset.writeDataPoint(e); } catch { /* best-effort */ } } }
    : { writeDataPoint() {} };
}

export function postgresAgentChannelHistory(env: Env): ReadAgentChannelHistory {
  return async ({ agentId, ...read }) => {
    const enc = shieldJson(await channelHistoryAs(env, { ...read, principal: { kind: "agent", id: agentId } }));
    return unshieldValue(JSON.parse(normalizeAgentChannelHistoryJson(enc.json)) as {
      messages: ChannelMessage[]; headSequence: number; ackedSequence: number; contentRevision?: number;
    }, enc.shielded);
  };
}

export function postgresAgentChannelEditedSince(env: Env): ReadAgentChannelEditedSince {
  return async ({ agentId, channelId, editedAfter, maxSequence, limit, snapshotFromSequence, editedVersions, afterEditedAt, afterSequence }) => {
    const payload = await channelEditedMessagesSinceAs(env, {
      channelId, editedAfter, maxSequence, limit,
      ...(snapshotFromSequence !== undefined ? { snapshotFromSequence } : {}),
      ...(editedVersions !== undefined ? { editedVersions } : {}),
      ...(afterEditedAt !== undefined ? { afterEditedAt } : {}),
      ...(afterSequence !== undefined ? { afterSequence } : {}),
      principal: { kind: "agent", id: agentId },
    });
    const enc = shieldJson(payload.entries);
    return { entries: unshieldValue(JSON.parse(normalizeEditedSinceEntriesJson(enc.json)), enc.shielded), hasMore: payload.hasMore, ...(payload.nextCursor ? { nextCursor: payload.nextCursor } : {}) };
  };
}
