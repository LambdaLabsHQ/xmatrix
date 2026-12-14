import { isLiveChannel, parseInstanceRecord, mergeInstanceRecord, parseInstanceActivity, mergeInstanceActivity, presenceInstanceId,
  accountQuotaUsageFromCandidates, withRegistrationQuota, mergeRegistrationPresentation,
  type RegistrationPresentation, type AgentRegistrationKey, type LlmUsage, type InstanceRecord, type InstanceActivity, type ChannelSnapshot, type LiveChannel, type AgentInstancePresence, type PresenceInstanceId } from "@xmatrix/protocol";
import { patchChannelsRegistrationQuota } from "./registration-quota-patch";
import { createRealtimeCollection, type RealtimeCollection, type RealtimeCollectionCommit } from "./realtime-collection";

/** Session-owned Instance facts. Channel lists are only metadata and query
 * windows; neither a late list nor an empty one can end a live Instance. */
export function createInstanceStore() {
  const records = createRealtimeCollection<InstanceRecord>();
  const activities = new Map<string, InstanceActivity>();
  const quotas = new Map<string, LlmUsage>();
  const registrationKey = (key: AgentRegistrationKey) => JSON.stringify([key.ownerUserId, key.machineId, key.harness]);
  const registrations = new Map<string, Map<string, RegistrationPresentation>>();
  const channelSpaces = new Map<string, string>();
  type Roster = Map<PresenceInstanceId, AgentInstancePresence>;
  const byChannel = new Map<string, ReadonlyMap<PresenceInstanceId, AgentInstancePresence>>();
  // Instance identities cannot move between registrations or Channels. Keep
  // their routing until removal, when the record itself is already gone.
  const routes = new Map<string, { channelId: string; account: string }>();
  const byAccount = new Map<string, Set<string>>();
  const listeners = new Map<string, Set<() => void>>();
  const modern = new Set<string>();
  const changes = new Set<(ids: readonly string[]) => void>();
  const hasAccountInSpace = (account: string, space: string) => {
    for (const id of byAccount.get(account) ?? []) {
      if (channelSpaces.get(routes.get(id)!.channelId) === space) return true;
    }
    return false;
  };
  const publish = (ids: Iterable<string>, touched = new Set<string>()) => {
    // Fork each affected roster once. All rosters must be visible before
    // even the first keyed listener can synchronously read the snapshot.
    const drafts = new Map<string, Roster>();
    for (const id of ids) {
      const record = records.get(id);
      let route = routes.get(id);
      if (!route) {
        if (!record) continue;
        const account = registrationKey(record.registration);
        route = { channelId: record.channelId, account };
        routes.set(id, route);
        const members = byAccount.get(account);
        if (members) members.add(id);
        else byAccount.set(account, new Set([id]));
      }
      const { channelId, account } = route;
      let roster = drafts.get(channelId);
      if (!roster) {
        roster = new Map(byChannel.get(channelId));
        drafts.set(channelId, roster);
        touched.add(channelId);
      }
      const key = presenceInstanceId(id);
      if (!record) {
        roster.delete(key);
        activities.delete(id);
        routes.delete(id);
        const members = byAccount.get(account)!;
        members.delete(id);
        if (!members.size) byAccount.delete(account);
        continue;
      }
      const activity = activities.get(id);
      if (activity && (activity.revision.version !== record.revision.version ||
          activity.revision.sequence < record.revision.sequence)) activities.delete(id);
      const work = activities.get(id);
      // A terminal record fences every old activity, including late packets.
      const active = work && (record.status !== "offline" || record.offlineReason) ? {
        activity: work.activity, intent: work.intent, files: work.files, runtimeState: work.runtimeState,
      } : undefined;
      const quota = quotas.get(account);
      const named = registrations.get(channelSpaces.get(channelId) ?? "")?.get(account);
      roster.set(key, { ...record, id: key, ...active,
        ...(named ? { agentName: named.displayName, label: `${named.displayName}:${record.channelInstanceId}` } : {}),
        ...(quota ? { usage: withRegistrationQuota(record.usage, quota) } : {}) });
    }
    if (!touched.size) return;
    for (const [channelId, draft] of drafts) byChannel.set(channelId, draft);
    const channelIds = [...touched];
    for (const notify of changes) notify(channelIds);
    for (const channelId of channelIds) for (const notify of listeners.get(channelId) ?? []) notify();
  };

  const remove = (drop: (record: InstanceRecord) => boolean, touched?: Set<string>) => {
    const removed: string[] = [];
    records.set(current => current.filter(record => {
      if (!drop(record)) return true;
      removed.push(record.id);
      return false;
    }), "live");
    publish(removed, touched);
  };

  const applyQuota = (registration: AgentRegistrationKey, incoming: LlmUsage) => {
    const key = registrationKey(registration);
    const held = quotas.get(key);
    const next = accountQuotaUsageFromCandidates(held, incoming);
    if (!next || (next.quotaObservedAt === held?.quotaObservedAt && JSON.stringify(next) === JSON.stringify(held))) return;
    quotas.set(key, next);
    return key;
  };

  const applyRecords = (parsed: readonly InstanceRecord[], channels: Set<string>, reads: readonly ChannelSnapshot[] = []) => {
    // Check identities before publishing any account or display changes.
    const updates = new Map<string, InstanceRecord>();
    const presentations: { channelId: string; presentation: RegistrationPresentation }[] = [];
    for (const record of parsed) {
      const held = updates.get(record.id) ?? records.get(record.id);
      const { registrationPresentation, ...fact } = record;
      if (registrationPresentation) presentations.push({ channelId: record.channelId, presentation: registrationPresentation });
      const next = mergeInstanceRecord(held, fact);
      if (next !== held) updates.set(record.id, next);
      channels.add(record.channelId);
    }

    const poolChanges = new Set<string>();
    for (const channel of reads) {
      if (channel.spaceId) channelSpaces.set(channel.id, channel.spaceId);
      if (!isLiveChannel(channel) || !channel.presence) continue;
      for (const instance of channel.presence.instances.values()) {
        if (!instance.registration || !instance.usage) continue;
        const account = applyQuota(instance.registration, instance.usage);
        if (account) poolChanges.add(account);
      }
    }
    const renamed = new Map<string, Set<string>>();
    for (const { channelId, presentation } of presentations) {
      const { spaceId } = presentation.key;
      if (!channelSpaces.has(channelId)) channelSpaces.set(channelId, spaceId);
      const account = registrationKey(presentation.key);
      const names = registrations.get(spaceId) ?? new Map<string, RegistrationPresentation>();
      const held = names.get(account);
      const next = mergeRegistrationPresentation(held, presentation);
      if (!next || next === held) continue;
      names.set(account, next);
      registrations.set(spaceId, names);
      const spaces = renamed.get(account) ?? new Set<string>();
      spaces.add(spaceId);
      renamed.set(account, spaces);
    }
    // One account may appear throughout the page. Fan out its final reading
    // once, and only within the named Spaces for presentation changes.
    const changed = new Set(updates.keys());
    for (const account of poolChanges) {
      for (const id of byAccount.get(account) ?? []) changed.add(id);
    }
    for (const [account, spaces] of renamed) {
      for (const id of byAccount.get(account) ?? []) {
        if (spaces.has(channelSpaces.get(routes.get(id)!.channelId) ?? "")) changed.add(id);
      }
    }
    const newlyModern = new Set<string>();
    for (const id of channels) {
      if (!modern.has(id)) newlyModern.add(id);
      modern.add(id);
    }
    if (updates.size) records.receive([...updates.values()]);
    publish(changed, newlyModern);
  };
  return {
    get: records.get,
    getSnapshot: records.getSnapshot,
    subscribeChanges(notify: (ids: readonly string[]) => void) {
      changes.add(notify);
      return () => { changes.delete(notify); };
    },
    forgetChannels(ids: ReadonlySet<string>) {
      if (!ids.size) return;
      remove(record => ids.has(record.channelId));
      for (const id of ids) { modern.delete(id); byChannel.delete(id); channelSpaces.delete(id); }
      for (const key of quotas.keys()) if (!byAccount.has(key)) quotas.delete(key);
      for (const [space, names] of registrations) {
        for (const key of names.keys()) {
          if (!hasAccountInSpace(key, space)) names.delete(key);
        }
        if (!names.size) registrations.delete(space);
      }
    },
    getChannel: (channelId: string) => byChannel.get(channelId),
    hasChannel: (channelId: string) => modern.has(channelId),
    receiveQuota(registration: AgentRegistrationKey, incoming: LlmUsage) {
      const account = applyQuota(registration, incoming);
      const members = account && byAccount.get(account);
      if (members) publish(members);
    },
    receive(incoming: readonly InstanceRecord[], channelId?: string) {
      const parsed = incoming.map(parseInstanceRecord);
      if (channelId && parsed.some(record => record.channelId !== channelId)) throw new TypeError("Instance escaped its Channel");
      applyRecords(parsed, new Set(channelId ? [channelId] : []));
    },
    /** A catalog read is one publication, including quota carried by legacy
     * presence and empty modern rosters. Validate each row's scope first. */
    receiveChannels(channels: readonly ChannelSnapshot[]) {
      const parsed: InstanceRecord[] = [];
      const scopes = new Set<string>();
      for (const channel of channels) {
        if (!channel.instanceRecords) continue;
        scopes.add(channel.id);
        for (const value of channel.instanceRecords) {
          const record = parseInstanceRecord(value);
          if (record.channelId !== channel.id) throw new TypeError("Instance escaped its Channel");
          parsed.push(record);
        }
      }
      applyRecords(parsed, scopes, channels);
    },
    receiveActivity(incoming: readonly InstanceActivity[]) {
      const updates = new Map<string, InstanceActivity>();
      for (const value of incoming) {
        const activity = parseInstanceActivity(value);
        const record = records.get(activity.instanceId);
        if (!record || record.channelId !== activity.channelId || record.revision.version !== activity.revision.version || activity.revision.sequence < record.revision.sequence ||
            record.status === "offline" && !record.offlineReason) continue;
        const held = updates.get(activity.instanceId) ?? activities.get(activity.instanceId);
        const next = mergeInstanceActivity(held, activity);
        if (next !== held) updates.set(activity.instanceId, next);
      }
      if (!updates.size) return;
      for (const [id, activity] of updates) activities.set(id, activity);
      publish(updates.keys());
    },
    /** An exact read may remove only the record it was asked about. A newer
     * stream observation that arrived during the read must survive its miss. */
    reconcileMissing(ids: readonly string[], asked: ReadonlyMap<string, InstanceRecord>) {
      const missing = new Set(ids.filter(id => asked.get(id) === records.get(id)));
      if (missing.size) remove(record => missing.has(record.id));
    },
    subscribeChannel(channelId: string, notify: () => void) {
      let own = listeners.get(channelId);
      if (!own) listeners.set(channelId, own = new Set());
      own.add(notify);
      return () => { own.delete(notify); if (!own.size) listeners.delete(channelId); };
    },
    clear() {
      const touched = new Set(modern);
      modern.clear(); activities.clear(); quotas.clear(); registrations.clear(); channelSpaces.clear();
      remove(() => true, touched);
      byChannel.clear();
    },
  };
}

export type InstanceStore = ReturnType<typeof createInstanceStore>;

/** The session's Channels. Live reads (get, getSnapshot, subscribe) are
 * LiveChannels: each carries its Instances, derived from the one Instance store.
 * Catalog reads are what lists hold, typed ChannelSnapshot, which has no
 * Instances, so a list copy cannot be handed to code that reads them.
 * Writes take any Channel; one that still carries legacy Instances keeps them
 * until its Instance records arrive. */
export type RealtimeChannels = Omit<RealtimeCollection<LiveChannel>,
  "getCatalogSnapshot" | "getCatalog" | "set" | "receive" | "commit" | "patchOne"> & {
  instances: InstanceStore;
  receiveQuota(registration: AgentRegistrationKey, usage: LlmUsage): void;
  getCatalogSnapshot: () => ChannelSnapshot[];
  getCatalog: (id: string) => ChannelSnapshot | undefined;
  set(update: readonly ChannelSnapshot[] | ((current: LiveChannel[]) => readonly ChannelSnapshot[]),
    kind?: "catalog" | "live"): void;
  patchOne(
    id: string,
    update: (current: LiveChannel) => ChannelSnapshot,
    reposition?: (items: readonly ChannelSnapshot[], index: number, item: ChannelSnapshot) => ChannelSnapshot[],
    kind?: "catalog" | "live",
  ): boolean;
  receive(incoming: readonly ChannelSnapshot[], captureSnapshot?: (items: LiveChannel[], previous: LiveChannel[]) => void): void;
  commit(commit: RealtimeCollectionCommit<ChannelSnapshot>, kind?: "catalog" | "live"): void;
};

/** Its Instance map is derived from the one store, never copied back into the Channel catalog. */
export function createRealtimeChannels(initial: ChannelSnapshot[] = []) {
  const metadata = createRealtimeCollection<ChannelSnapshot>();
  const instances = createInstanceStore();
  const views = new Map<string, { channel: ChannelSnapshot; records: ReturnType<InstanceStore["getChannel"]>; view: LiveChannel }>();
  const view = (channel: ChannelSnapshot | undefined): LiveChannel | undefined => {
    if (!channel) return undefined;
    const modern = instances.hasChannel(channel.id);
    // A Channel no Instance record has reached yet keeps what its own read said.
    if (!modern && isLiveChannel(channel)) return channel;
    const records = modern ? instances.getChannel(channel.id) : undefined;
    const held = views.get(channel.id);
    if (held?.channel === channel && held.records === records) return held.view;
    const next: LiveChannel = { ...channel, presence: { channelId: channel.id,
      humans: channel.presence?.humans ?? new Map(), instances: records ?? new Map(),
      ...(channel.presence?.humansCovered === false ? { humansCovered: false as const } : {}) } };
    views.set(channel.id, { channel, records, view: next });
    return next;
  };
  // Only legacy rosters need compatibility patches on quota frames. A
  // partial read can add one, a full replacement can prove none remain.
  let hasLegacy = false;
  const ingest = (channels: readonly ChannelSnapshot[], partial = false) => {
    const incoming: ChannelSnapshot[] = [];
    let legacy = partial && hasLegacy;
    const items = channels.map(channel => {
      const held = views.get(channel.id);
      if (held?.view === channel) return held.channel;
      incoming.push(channel);
      if (!channel.instanceRecords && !instances.hasChannel(channel.id)) {
        if (isLiveChannel(channel) && channel.presence?.instances.size) legacy = true;
        return channel;
      }
      // The catalog keeps people only. Instances live in their records.
      const rest = { ...channel };
      delete rest.instanceRecords;
      delete rest.missingInstanceIds;
      if (!rest.presence) return rest;
      const { channelId, humans, humansCovered } = rest.presence;
      return { ...rest, presence: { channelId, humans, ...(humansCovered === false ? { humansCovered } : {}) } };
    });
    if (incoming.length) instances.receiveChannels(incoming);
    hasLegacy = legacy;
    return items;
  };
  let basis: ChannelSnapshot[] | undefined;
  let snapshot: LiveChannel[] = [];
  let positions: Map<string, number> | undefined;
  const dirty = new Set<string>();
  instances.subscribeChanges(ids => {
    for (const id of ids) if (metadata.get(id)) dirty.add(id);
  });
  const getSnapshot = () => {
    const current = metadata.getSnapshot();
    if (basis !== current) {
      positions = undefined;
      snapshot = current.map(channel => view(channel)!);
      basis = current;
    } else if (dirty.size) {
      // Only a reader of the whole list needs an index. Catalog replacement
      // and reordering discard it along with the corresponding snapshot.
      positions ??= new Map(current.map((channel, index) => [channel.id, index]));
      const next = snapshot.slice();
      for (const id of dirty) {
        const index = positions.get(id)!;
        next[index] = view(current[index])!;
      }
      snapshot = next;
    }
    dirty.clear();
    return snapshot;
  };
  const store: RealtimeChannels = {
    ...metadata,
    instances,
    receiveQuota(registration, usage) {
      instances.receiveQuota(registration, usage);
      if (hasLegacy) store.set(current => patchChannelsRegistrationQuota(current, registration, usage, instances.hasChannel));
    },
    get: id => view(metadata.get(id)),
    getSnapshot,
    subscribe(notify) {
      const offMetadata = metadata.subscribe(notify);
      const offInstances = instances.subscribeChanges(() => notify());
      return () => { offMetadata(); offInstances(); };
    },
    subscribeChanges(notify) {
      const offMetadata = metadata.subscribeChanges(notify);
      const offInstances = instances.subscribeChanges(notify);
      return () => { offMetadata(); offInstances(); };
    },
    subscribeKey(id, notify) {
      const offMetadata = metadata.subscribeKey(id, notify);
      const offInstances = instances.subscribeChannel(id, notify);
      return () => { offMetadata(); offInstances(); };
    },
    set(update, kind = "catalog") {
      const current = getSnapshot();
      const next = typeof update === "function" ? update(current) : update;
      if (next !== current) {
        const kept = new Set(next.map(channel => channel.id));
        const removed = new Set(current.filter(channel => !kept.has(channel.id)).map(channel => channel.id));
        instances.forgetChannels(removed);
        for (const id of removed) views.delete(id);
        metadata.set(ingest(next), kind);
      }
    },
    patchOne(id, update, reposition, kind = "catalog") {
      const currentMeta = metadata.get(id);
      if (!currentMeta) return false;
      const beforeView = view(currentMeta)!;
      const afterCandidate = update(beforeView);
      if (afterCandidate === beforeView) return false;
      const [ingested] = ingest([afterCandidate], true);
      if (!ingested) return false;
      return metadata.patchOne(id, () => ingested, reposition, kind);
    },
    receive(incoming, capture) {
      const before = getSnapshot();
      const updates = ingest(incoming, true);
      metadata.receive(updates, (current, previous) => {
        // The unsorted collection replaces existing keys in insertion order.
        // Reuse the projection only for that exact basis. Inserts, reorders
        // and intervening catalog writes take the full snapshot path.
        if (updates.length && basis === previous && current.length === previous.length) {
          positions ??= new Map(previous.map((channel, index) => [channel.id, index]));
          if (positions.size === previous.length) {
            basis = current;
            // Ingest may also have dirtied other Channels sharing an account.
            for (const channel of updates) dirty.add(channel.id);
          }
        }
        capture?.(getSnapshot(), before);
      });
    },
    commit(commit, kind = "catalog") {
      const items = ingest(commit.items);
      metadata.commit({ ...commit, items, byId: new Map(items.map(channel => [channel.id, channel])) }, kind);
    },
  };
  if (initial.length) store.set(initial);
  return store;
}
