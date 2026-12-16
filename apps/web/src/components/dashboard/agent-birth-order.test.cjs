const {
  FIXTURE_AGENT_REGISTRATION,
  decodeChannelSnapshot,
  channelInstances,
  firstChannelInstance,
  legacyChannelMembers,
} = require("./channel-presence-test-fixture.cjs");
const assert = require("node:assert/strict");
const test = require("node:test");
const { QueryClient } = require("@tanstack/react-query");
const { decodeChannelAgentPresence } = require("@xmatrix/protocol");
const { loadWorkspaceShellModuleMap, loadShellFunctions } = require("./workspace-shell-source-fixture.cjs");

const shellModules = loadWorkspaceShellModuleMap(__dirname, [
  "use-channel-catalog-paging.ts",
  "channel-viewer-state.ts",
  "../../lib/same-value.ts",
  "../../lib/relay-v2/channel-content-revision.ts",
]);
require("./typescript-require.cjs").installTypeScriptRequire();
const { withChannelReadState } = require("./channel-read-state.ts");
const { createViewerReads, readAskedNow } = require("./channel-message-summary.ts");
const { leasedResolveQuery } = require("./channel-catalog-refresh.ts");

// Pure helpers only — no React or workspace shell runtime.
const ORDERING_FUNCTIONS = [
  "aheadOfRead",
  "mergeChannels",
  "commitCatalogChannels",
  "mergeChannelViewerState",
  "mergeChannelMemberReadSequences",
  "parseChannelContentRevision",
  "mergeMonotonicChannelAuthority",
  "mergeMonotonicSequence",
  "mergeChannelListHydratedFields",
  "timestampMs",
  "compareChannelAgentAvatarBirthOrder",
  "isPlainObject",
  "sameValue",
  "instanceLifecycleReportApplies",
  "mergeAgentInstancePresence",
  "mergeAccountLevelLlmUsage",
  "accountQuotaUsageFromCandidates",
  "usageWithoutQuota",
  "mergeUsageAttributes",
  "agentMemberUsage",
  "busiestAgentInstance",
  "preferredQuotaUsage",
  "hasQuotaMeterUsage",
  "providerQuotaUsages",
  "patchChannelAgentPresenceFromAgent",
  "mergeLlmUsagePreferringQuotas",
  "mergeChannelPresence",
  "removeChannelAgentInstancePresence",
  "channelsAfterAgentInstanceOffline",
  "channelsWithAgentPresence",
  "agentPresenceEndsWaits",
  "patchChannelAgentPresenceFromMessage",
];

const functions = loadShellFunctions(
  shellModules,
  ORDERING_FUNCTIONS,
  "exports.mergeChannels = mergeChannels; exports.commitCatalogChannels = commitCatalogChannels;",
  { previewTime: require("./flow-preview.ts").previewTime },
);
const {
  mergeChannels,
  compareChannelAgentAvatarBirthOrder,
  mergeAgentInstancePresence,
  patchChannelAgentPresenceFromAgent,
  mergeChannelPresence,
  removeChannelAgentInstancePresence,
  channelsAfterAgentInstanceOffline,
  channelsWithAgentPresence,
  agentPresenceEndsWaits,
  patchChannelAgentPresenceFromMessage,
  commitCatalogChannels,
} = functions;

function agentMember(instances, extra = {}) {
  return { registration: FIXTURE_AGENT_REGISTRATION, kind: "agent", instances, ...extra };
}

function channelWithMember(memberKey, instances, { id = "channel-1", memberExtra = {}, extraPresence = {} } = {}) {
  return decodeChannelSnapshot({
    id,
    memberPresence: { [memberKey]: agentMember(instances, memberExtra), ...extraPresence },
  });
}

function attentionAt(sequence) {
  return {
    channelId: "channel-1",
    unreadAttentionCount: 1,
    lastMessageId: `m${sequence}`,
    lastMessageSequence: sequence,
    updatedAt: "2026-10-13T08:00:00Z",
  };
}

function channelRead(extra = {}) {
  return {
    id: "channel-1",
    messageCount: 42,
    historyHeadSequence: 42,
    readSequence: 42,
    updatedAt: "2026-10-13T08:00:42Z",
    ...extra,
  };
}

function instanceRecord(overrides = {}) {
  return {
    id: "instance-1",
    channelInstanceId: "1",
    connectedAt: "2026-08-01T10:00:00.000Z",
    lastSeenAt: "2026-08-01T10:00:00.000Z",
    status: "online",
    ...overrides,
  };
}

function livePresence(instanceId) {
  return agentMember([instanceRecord({ id: instanceId })], { label: "Codex" });
}

/** Channel 1 with two live Codex Instances: `instance-1` and a busy `instance-2`. */
function channelWithTwoCodexInstances() {
  return channelWithMember("agent:codex", [
    instanceRecord({ id: "instance-1" }),
    instanceRecord({
      id: "instance-2",
      channelInstanceId: "2",
      connectedAt: "2026-08-01T10:01:00.000Z",
      lastSeenAt: "2026-08-01T10:01:00.000Z",
      status: "busy",
    }),
  ], { memberExtra: { label: "Codex" } });
}

test("a cached catalog row replayed after a message never drops an Instance that connected since", () => {
  // Read at page load, before the summon: no Instance yet.
  const cached = channelWithMember("agent-1", []);
  let channels = commitCatalogChannels([], [cached], new Set([cached]));
  // The summoned Instance connects and channel_updated shows it.
  const connected = instanceRecord({ connectedAt: "2026-10-13T07:45:58Z", lastSeenAt: "2026-10-13T07:45:58Z" });
  channels = mergeChannels(channels, [channelWithMember("agent-1", [connected])]);
  // Its first message moves the cached row, the same Channel object, to the top.
  channels = commitCatalogChannels(channels, [cached], new Set());
  assert.deepEqual(channelInstances(channels[0]).map((instance) => instance.id), ["instance-1"]);
  // A fresh read is applied, and a Channel the entity table lost comes back.
  const fresh = channelWithMember("agent-1", []);
  assert.deepEqual(channelInstances(commitCatalogChannels(channels, [fresh], new Set([fresh]))[0]), []);
  assert.deepEqual(commitCatalogChannels([], [cached], new Set()).map((channel) => channel.id), ["channel-1"]);
});

test("a catalog read older than what the socket has said does not take the Channel back", () => {
  const live = channelRead({
    readSequence: 40,
    lastMessage: { messageId: "m42", sentAt: "2026-10-13T08:00:42Z" },
  });
  const read = channelRead({
    messageCount: 41,
    historyHeadSequence: 41,
    readSequence: 41,
    updatedAt: "2026-10-13T08:00:41Z",
    lastMessage: { messageId: "m41", sentAt: "2026-10-13T08:00:41Z" },
  });
  const [merged] = mergeChannels([live], [read]);
  assert.equal(merged.messageCount, 42);
  assert.equal(merged.historyHeadSequence, 42);
  assert.equal(merged.updatedAt, "2026-10-13T08:00:42Z");
  assert.equal(merged.lastMessage.messageId, "m42");
  // What the reader has read is the read's to say, and only moves forward.
  assert.equal(merged.readSequence, 41);
  // A read that is ahead is taken as it is, and one for a Channel not here yet too.
  const ahead = { ...read, messageCount: 44, historyHeadSequence: 44, updatedAt: "2026-10-13T08:00:44Z" };
  assert.equal(mergeChannels([live], [ahead])[0].messageCount, 44);
  assert.deepEqual(mergeChannels([], [read])[0], decodeChannelSnapshot(read));
  // The reader's own read of the Channel is told that it landed, with what it merged to.
  const settled = [];
  mergeChannels([live], [read], (channel) => {
    settled.push(channel.messageCount);
    return channel;
  });
  assert.deepEqual(settled, [41]);
});

test("a read from before the reader caught up neither takes their cursor back nor brings back what they cleared", () => {
  // Two reads of the Channel were on their way. The first landed and was brought up to message 42.
  let channels = mergeChannels([], [channelRead({ readSequence: 40, attention: attentionAt(41) })]);
  // The reader opened it: the Hub acknowledged 42, which is past the mention, so the summary is gone.
  channels = channels.map((channel) => withChannelReadState(channel, { readSequence: 42, attention: undefined }));
  // The second read, taken at 41 with the reader at 40, lands now.
  const stale = channelRead({
    messageCount: 41,
    historyHeadSequence: 41,
    readSequence: 40,
    attention: attentionAt(41),
    updatedAt: "2026-10-13T08:00:41Z",
  });
  const [afterStale] = mergeChannels(channels, [stale]);
  assert.equal(afterStale.readSequence, 42);
  assert.equal(afterStale.attention, undefined);
  assert.equal(afterStale.messageCount, 42);
  // A mention that came after what they read still shows, on a read just as old.
  const [mentioned] = mergeChannels(channels, [{ ...stale, attention: attentionAt(43) }]);
  assert.equal(mentioned.readSequence, 42);
  assert.equal(mentioned.attention.lastMessageSequence, 43);
  // A read that is not behind the reader says what waits on them, whatever it says.
  const [current] = mergeChannels(channels, [{ ...stale, messageCount: 43, readSequence: 42, attention: attentionAt(43) }]);
  assert.equal(current.attention.lastMessageId, "m43");
  const [cleared] = mergeChannels([{ ...channels[0], attention: attentionAt(41), readSequence: 40 }], [{ ...stale, readSequence: 41 }]);
  assert.equal(cleared.readSequence, 41);
  assert.equal(cleared.attention.lastMessageSequence, 41);
});

test("a read asked before the reader answered a wait does not bring the wait back at the same cursor", () => {
  const reads = createViewerReads();
  const read = (extra = {}) => channelRead({ attention: attentionAt(41), ...extra });
  // The reader has read all 42; message 41 asked them something and still waits.
  let channels = mergeChannels([], [read()], reads.settle, reads.outdated);
  // A read of the Channel is asked. Before it answers, the reader marks the wait done:
  // the Hub acknowledges at the same cursor, with nothing waiting any more.
  const askedBefore = read();
  readAskedNow()(askedBefore);
  reads.answered("channel-1");
  channels = channels.map((channel) => withChannelReadState(channel, { readSequence: 42, attention: undefined }));
  const [afterOld] = mergeChannels(channels, [askedBefore], reads.settle, reads.outdated);
  assert.equal(afterOld.readSequence, 42);
  assert.equal(afterOld.attention, undefined);
  // The same read may still tell of a mention past what they have read.
  const mentionPast = read({ messageCount: 43, historyHeadSequence: 43, attention: attentionAt(43) });
  const [afterMention] = mergeChannels(channels, [mentionPast], reads.settle, () => true);
  assert.equal(afterMention.attention.lastMessageSequence, 43);
  assert.equal(afterMention.readSequence, 42);
  // A read asked after the answer is the Hub's word again: a wait it still reports is a wait.
  const askedAfter = read();
  readAskedNow()(askedAfter);
  const [afterNew] = mergeChannels(channels, [askedAfter], reads.settle, reads.outdated);
  assert.equal(afterNew.attention.lastMessageSequence, 41);
});

test("a read's answer taken again from the cache is as old as when it was asked", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const reads = createViewerReads();
  const hub = channelRead({ messageCount: 41, historyHeadSequence: 41, readSequence: 40, updatedAt: "2026-10-13T08:00:41Z" });
  // The hook's own read of one Channel under one authorization: a real fetchQuery of the leased query.
  const read = (fresh) => client.fetchQuery(leasedResolveQuery({
    queryKey: ["xmatrix", "hub", "user", "channels", "space", "resolve", ["channel-1"], null, true],
    lease: { id: 1 },
    fresh,
    asked: readAskedNow,
    read: async () => ({ protocolVersion: 1, pathsByChannelId: {}, channels: [{ ...hub }] }),
  }));
  try {
    let channels = mergeChannels([], (await read()).channels, reads.settle, reads.outdated);
    // The same Channels are read again, and the Hub says more of this one: the reader at 42, message 41 waiting on them.
    Object.assign(hub, channelRead({ attention: attentionAt(41) }));
    channels = mergeChannels(channels, (await read(true)).channels, reads.settle, reads.outdated);
    assert.equal(channels[0].attention.lastMessageSequence, 41);
    // The reader marks the wait done: the Hub acknowledges at the same cursor, with nothing waiting any more.
    reads.answered("channel-1");
    channels = channels.map((channel) => withChannelReadState(channel, { readSequence: 42, attention: undefined }));
    // The answer is still fresh, so the next read takes it from the cache: it was asked before the acknowledgement.
    const cached = (await read()).channels;
    assert.equal(cached[0].attention.lastMessageSequence, 41);
    assert.equal(reads.outdated(cached[0]), true);
    const [after] = mergeChannels(channels, cached, reads.settle, reads.outdated);
    assert.equal(after.readSequence, 42);
    assert.equal(after.attention, undefined);
  } finally {
    client.clear();
  }
});

test("paged catalog refresh retains live labels and busy state, then accepts idle and removal", () => {
  const initial = instanceRecord({ status: "idle", connectedAt: "2026-09-19T10:00:00Z", lastSeenAt: "2026-09-19T10:00:00Z" });
  const live = mergeAgentInstancePresence(initial, {
    ...initial,
    status: "busy",
    activity: "Working",
    lastSeenAt: "2026-09-19T10:00:10Z",
    model: "gpt-live",
    effort: "high",
    statusChips: [{ id: "sandbox", label: "Sandbox", value: "workspace-write" }],
    gitBranch: "fix/presence",
    runtimeState: { status: "running" },
  });
  const channel = (instance) => channelWithMember("agent-1", [instance]);
  const instance = (channels) => firstChannelInstance(channels[0]);
  let channels = mergeChannels([channel(live)], [channel(initial)]);
  assert.deepEqual(instance(channels), firstChannelInstance(channel(live)), "a delayed page must not replace the live card");
  channels = mergeChannels(channels, [channel({ ...initial, status: "busy", lastSeenAt: "2026-09-19T10:00:15Z" })]);
  assert.equal(instance(channels).model, "gpt-live");
  assert.equal(instance(channels).effort, "high");
  assert.deepEqual(instance(channels).statusChips, live.statusChips);
  channels = mergeChannels(channels, [channel({ ...initial, lastSeenAt: "2026-09-19T10:00:20Z" })]);
  assert.equal(instance(channels).status, "idle");
  assert.equal(instance(channels).activity, undefined, "idle cannot retain the old Working label");
  assert.equal(instance(channels).runtimeState, undefined);
  channels = mergeChannels(channels, [decodeChannelSnapshot({ id: "channel-1", memberPresence: {} })]);
  assert.deepEqual(legacyChannelMembers(channels[0]), {}, "authoritative removal must still clear the card");
});

test("instance presence merge rejects stale idle and reborn retains its identity", () => {
  const current = instanceRecord({
    id: "old",
    status: "busy",
    model: "gpt-live",
    connectedAt: "2026-09-19T10:00:00Z",
    lastSeenAt: "2026-09-19T10:00:10Z",
  });
  assert.equal(mergeAgentInstancePresence(current, { ...current, status: "idle", model: "gpt-old", lastSeenAt: "2026-09-19T10:00:05Z" }), current);
  assert.equal(mergeAgentInstancePresence(current, { ...current, status: "offline", lastSeenAt: "2026-09-19T10:00:05Z" }).status, "offline");
  const reborn = mergeAgentInstancePresence(current, instanceRecord({
    id: "old",
    status: "online",
    connectedAt: "2026-09-19T10:00:20Z",
    lastSeenAt: "2026-09-19T10:00:20Z",
  }));
  assert.equal(reborn.model, "gpt-live");
  assert.equal(reborn.status, "online");
  assert.equal(reborn.connectedAt, current.connectedAt);
});

test("an Agent message without an ordinal never creates an unaddressable live card", () => {
  const next = patchChannelAgentPresenceFromMessage(
    decodeChannelSnapshot({ id: "channel-1", memberPresence: {} }),
    {
      messageId: "message-1",
      channelId: "channel-1",
      sentAt: "2026-09-05T00:00:00.000Z",
      from: { kind: "agent", identityId: "agent:codex", instanceId: "instance-new", label: "Codex" },
    },
  );
  assert.deepEqual(Object.values(legacyChannelMembers(next)).flatMap((p) => p.instances || []), []);
});

test("an incomplete Agent message may update only its already-known exact Instance", () => {
  const next = patchChannelAgentPresenceFromMessage(
    channelWithMember("agent:codex", [
      instanceRecord({
        id: "instance-known",
        channelInstanceId: "7",
        label: "Codex:7",
        connectedAt: "2026-09-05T00:00:00.000Z",
        lastSeenAt: "2026-09-05T00:00:00.000Z",
      }),
    ], { memberExtra: { label: "Codex" } }),
    {
      messageId: "message-2",
      channelId: "channel-1",
      sentAt: "2026-09-05T00:01:00.000Z",
      from: {
        kind: "agent",
        identityId: "agent:codex",
        instanceId: "instance-known",
        label: "Codex",
        goal: { status: "working", summary: "Test" },
      },
    },
  );
  assert.equal(channelInstances(next).length, 1);
  assert.equal(firstChannelInstance(next).channelInstanceId, "7");
  assert.equal(firstChannelInstance(next).status, "busy");
});

test("a message updates its exact catalog Instance under a different member key", () => {
  const channel = channelWithMember(
    "instance-claude",
    [instanceRecord({ id: "instance-claude", connectedAt: "2026-10-16T07:00:00Z", lastSeenAt: "2026-10-16T07:00:00Z" })],
    {
      memberExtra: {
        registration: { ownerUserId: "owner-1", machineId: "machine-1", harness: "claude" },
        label: "Claude",
        avatarUrl: "/agent-vendors/claude.svg",
      },
    },
  );
  const entry = {
    channelId: channel.id,
    sentAt: "2026-10-16T07:01:00Z",
    from: {
      kind: "agent",
      identityId: "agent:instance-claude",
      agentName: "Claude",
      instanceId: "instance-claude",
      channelInstanceId: "1",
      instanceLabel: "Claude:1",
    },
  };
  const next = patchChannelAgentPresenceFromMessage(channel, entry);
  assert.deepEqual(Object.keys(legacyChannelMembers(next)), ["instance-claude"]);
  const presence = firstChannelInstance(next);
  assert.equal(channelInstances(next).length, 1);
  assert.equal(presence.status, "busy");
  // Its face comes from the registration's harness (faces.ts), not a picture the presence carries.
  assert.equal(legacyChannelMembers(next)[presence.id].registration.harness, "claude");

  // A message from an unknown identity cannot create another Instance.
  const other = patchChannelAgentPresenceFromMessage(next, {
    ...entry,
    from: { ...entry.from, identityId: "agent:other-claude", instanceId: "instance-other" },
  });
  assert.equal(other, next);
});

test("unknown or stopped Instance messages and cross-Channel links cannot create residents", () => {
  const channel = decodeChannelSnapshot({ id: "channel-1", memberPresence: {} });
  const entry = {
    channelId: channel.id,
    sentAt: "2026-10-16T07:01:00Z",
    from: { kind: "agent", identityId: "agent:instance-claude", instanceId: "instance-claude", channelInstanceId: "1" },
  };
  assert.equal(patchChannelAgentPresenceFromMessage(channel, entry), channel);
  assert.equal(patchChannelAgentPresenceFromMessage(channel, { ...entry, from: { ...entry.from, originChannelId: "other-channel" } }), channel);
  assert.throws(() => removeChannelAgentInstancePresence(channel, { agentId: "unused", channelInstanceId: "1" }), TypeError);
});

test("Agents detail rows sort by birth connectedAt, not lastSeen activity", () => {
  const avatarItem = (key, member, instance) => ({ key, member, instance, connectedAt: instance.connectedAt, instanceIndex: 0 });
  const older = avatarItem("agent:a:old", "agent:a", instanceRecord({ id: "old", lastSeenAt: "2026-08-01T12:00:00.000Z", status: "idle" }));
  const newer = avatarItem("agent:b:new", "agent:b", instanceRecord({
    id: "new",
    connectedAt: "2026-08-01T11:00:00.000Z",
    lastSeenAt: "2026-08-01T13:00:00.000Z",
    status: "busy",
  }));
  assert.deepEqual([newer, older].sort(compareChannelAgentAvatarBirthOrder).map((item) => item.key), ["agent:a:old", "agent:b:new"]);
});

test("live presence merge never advances connectedAt birth clock", () => {
  const birth = "2026-08-01T10:00:00.000Z";
  const merged = mergeAgentInstancePresence(
    instanceRecord({ connectedAt: birth, lastSeenAt: birth, status: "idle" }),
    instanceRecord({ connectedAt: "2026-08-01T12:00:00.000Z", lastSeenAt: "2026-08-01T12:00:00.000Z", status: "busy", activity: "Thinking" }),
  );
  assert.equal(merged.connectedAt, birth);
  assert.equal(merged.status, "busy");
  assert.equal(merged.activity, "Thinking");
});

test("heartbeat presence patch preserves runtime presentation tags", () => {
  const presentation = {
    model: "gpt-5",
    models: [{ id: "gpt-5", label: "GPT-5" }],
    effort: "high",
    commands: [{ token: "/model", label: "Model" }],
    statusChips: [
      { id: "model", label: "Model", value: "gpt-5" },
      { id: "effort", label: "Effort", value: "high" },
    ],
    gitBranch: "fix/preserve-tags",
  };
  const base = instanceRecord({ connectedAt: "2026-09-19T10:00:00.000Z", lastSeenAt: "2026-09-19T10:00:00.000Z", status: "busy" });
  const merged = mergeAgentInstancePresence(
    { ...base, ...presentation },
    { ...base, lastSeenAt: "2026-09-19T10:00:05.000Z", runtimeState: { status: "running" } },
  );
  for (const [field, value] of Object.entries(presentation)) {
    assert.deepEqual(merged[field], value, `${field} survives a heartbeat patch`);
  }
});

test("catalog merge keeps earlier birth when reborn carries a newer socket clock", () => {
  const birth = "2026-08-01T09:00:00.000Z";
  const merged = mergeAgentInstancePresence(
    instanceRecord({ id: "instance-old", channelInstanceId: "2", connectedAt: birth, lastSeenAt: birth, status: "offline" }),
    instanceRecord({ id: "instance-old", channelInstanceId: "2", connectedAt: "2026-08-01T14:00:00.000Z", lastSeenAt: "2026-08-01T14:00:00.000Z" }),
  );
  assert.equal(merged.connectedAt, birth);
  assert.equal(merged.id, "instance-old");
  assert.equal(merged.status, "online");
});

test("catalog presence snapshot cannot erase live runtime presentation tags", () => {
  const statusChips = [{ id: "model", label: "Model", value: "claude-opus-4-1" }];
  const base = instanceRecord({ connectedAt: "2026-09-19T10:00:00.000Z", lastSeenAt: "2026-09-19T10:00:00.000Z" });
  const merged = mergeAgentInstancePresence(
    {
      ...base,
      lastSeenAt: "2026-09-19T10:00:10.000Z",
      status: "busy",
      model: "claude-opus-4-1",
      effort: "high",
      statusChips,
      gitBranch: "fix/preserve-tags",
    },
    base,
  );
  assert.equal(merged.model, "claude-opus-4-1");
  assert.equal(merged.effort, "high");
  assert.deepEqual(merged.statusChips, statusChips);
  assert.equal(merged.gitBranch, "fix/preserve-tags");
});

test("empty memberPresence clears leftover Agent chips while omitted memberPresence keeps prior snapshot", () => {
  const prior = decodeChannelSnapshot({ id: "channel-1", memberPresence: { "agent:codex": livePresence("instance-1") } }).presence;
  const empty = decodeChannelSnapshot({ id: "channel-1", memberPresence: {} }).presence;
  assert.equal(mergeChannelPresence(prior, empty).instances.size, 0);
  const rawPrior = { "agent:codex": livePresence("instance-1") };
  assert.equal(mergeChannelPresence(rawPrior, undefined), rawPrior);
});

test("removing stopped Instances decrements chips and drops the Agent presence row when last leaves", () => {
  const afterOne = removeChannelAgentInstancePresence(channelWithTwoCodexInstances(), {
    agentId: "agent:codex",
    instanceId: "instance-1",
  });
  assert.deepEqual(channelInstances(afterOne).map((instance) => instance.id), ["instance-2"]);

  const single = decodeChannelSnapshot({ id: "channel-1", memberPresence: { "agent:codex": livePresence("instance-1") } });
  const afterLast = removeChannelAgentInstancePresence(single, { agentId: "agent:codex", instanceId: "instance-1" });
  assert.deepEqual(legacyChannelMembers(afterLast), {});
});

test("offline lifecycle updates decrement the channel chip list one Instance at a time", () => {
  const afterFirst = channelsAfterAgentInstanceOffline([channelWithTwoCodexInstances()], {
    channelId: "channel-1",
    agentId: "agent:codex",
    instanceId: "instance-1",
  });
  assert.deepEqual(channelInstances(afterFirst[0]).map((instance) => instance.id), ["instance-2"]);
  const afterSecond = channelsAfterAgentInstanceOffline(afterFirst, {
    channelId: "channel-1",
    agentId: "agent:codex",
    instanceId: "instance-2",
  });
  assert.deepEqual(legacyChannelMembers(afterSecond[0]), {});
});

test("a woken Instance never takes back the moon from a catalog snapshot read before the wake", () => {
  const asleep = instanceRecord({
    id: "ch:1",
    status: "offline",
    rest: "sleeping",
    connectedAt: "2026-10-02T07:00:00Z",
    lastSeenAt: "2026-10-02T07:50:00Z",
  });
  const channel = (instance) => channelWithMember("ch:1", [instance], { id: "ch", memberExtra: { label: "claude" } });
  const instance = (channels) => firstChannelInstance(channels[0]);
  // The woken Instance replies: the message proves it is live.
  let channels = [patchChannelAgentPresenceFromMessage(channel(asleep), {
    channelId: "ch",
    sentAt: "2026-10-02T08:26:10Z",
    from: { kind: "agent", identityId: "ch:1", instanceId: "ch:1", channelInstanceId: "1" },
  })];
  assert.equal(instance(channels).status, "busy");
  assert.equal(instance(channels).rest, undefined, "the sleep's rest goes with the sleep's status");
  // The query cache replays the page it read before the wake.
  channels = mergeChannels(channels, [channel(asleep)]);
  assert.equal(instance(channels).status, "busy", "a snapshot from before the wake cannot put it back to sleep");
  // The refetched page reads the connect row, older than the reply but newer than the sleep.
  channels = mergeChannels(channels, [channel({ ...asleep, status: "online", rest: undefined, lastSeenAt: "2026-10-02T08:26:00Z" })]);
  assert.equal(instance(channels).status, "busy");
  // The turn ends: idle from the live socket, which names its principal, not the catalog key.
  channels = channels.map((current) => patchChannelAgentPresenceFromAgent(current, {
    id: "principal-agent",
    name: "claude",
    lastSeenAt: "2026-10-02T08:27:30Z",
    instances: [instanceRecord({
      id: "ch:1",
      channelId: "ch",
      status: "idle",
      connectedAt: "2026-10-02T08:26:00Z",
      lastSeenAt: "2026-10-02T08:27:30Z",
    })],
  }));
  assert.equal(instance(channels).status, "idle", "a live report reaches the Instance under any member key");
  // It sleeps again: the newer resting snapshot applies whole.
  channels = mergeChannels(channels, [channel({ ...asleep, lastSeenAt: "2026-10-02T09:00:00Z" })]);
  assert.equal(instance(channels).status, "offline");
  assert.equal(instance(channels).rest, "sleeping");
});

test("lifecycle is one report: status, rest and offlineReason never mix across reports", () => {
  const live = instanceRecord({ id: "i", status: "busy", connectedAt: "2026-10-02T08:00:00Z", lastSeenAt: "2026-10-02T08:10:00Z" });
  const resting = { ...live, status: "offline", rest: "sleeping", lastSeenAt: "2026-10-02T08:05:00Z" };
  assert.equal(mergeAgentInstancePresence(live, resting), live, "an older resting report is stale");
  const asleep = mergeAgentInstancePresence(live, { ...resting, lastSeenAt: "2026-10-02T08:20:00Z" });
  assert.equal(asleep.rest, "sleeping");
  assert.equal(asleep.lastSeenAt, "2026-10-02T08:20:00Z");
  const machineOffline = mergeAgentInstancePresence(live, {
    ...live,
    status: "offline",
    offlineReason: "machine_offline",
    lastSeenAt: "2026-10-02T08:01:00Z",
  });
  assert.equal(machineOffline.status, "offline", "an unreachable machine is reported live and always applies");
  assert.equal(machineOffline.offlineReason, "machine_offline");
  assert.equal(machineOffline.lastSeenAt, live.lastSeenAt, "its older clock does not rewind lastSeenAt");
  const back = mergeAgentInstancePresence(machineOffline, { ...live, status: "idle", lastSeenAt: "2026-10-02T08:30:00Z" });
  assert.equal(back.offlineReason, undefined);
  assert.equal(back.status, "idle");
});

{
  const { mergeAccountLevelLlmUsage, mergeLlmUsagePreferringQuotas, agentMemberUsage } = functions;
  const sample = (at, percent, totalTokens) => ({
    quotaSource: "provider_api",
    quotaObservedAt: at,
    quotaUsages: [{ label: "5h", percent }],
    totalTokens,
  });
  const old = sample("2026-10-03T21:00:00Z", 99, 7);
  const fresh = sample("2026-10-03T21:01:00Z", 12, 9);
  const accepted = mergeAccountLevelLlmUsage(old, fresh);
  assert.equal(accepted.quotaUsages[0].percent, 12, "newer lower usage replaces the whole quota sample");
  const delayed = mergeAccountLevelLlmUsage(accepted, old);
  assert.equal(delayed.quotaUsages[0].percent, 12, "a delayed high reading cannot reverse it");
  assert.equal(delayed.quotaObservedAt, fresh.quotaObservedAt);
  assert.equal(delayed.totalTokens, 7, "Instance accounting is independent from quota ordering");
  assert.equal(mergeAccountLevelLlmUsage(accepted, { totalTokens: 11 }).quotaObservedAt, fresh.quotaObservedAt);

  const at = "2026-10-03T21:01:00Z";
  const observed = sample(at, 99, 7);
  const expired = { quotaState: "unknown", quotaObservedAt: at };
  const cleared = mergeAccountLevelLlmUsage(observed, expired);
  assert.equal(cleared.quotaUsages, undefined);
  assert.equal(cleared.quotaState, "unknown");
  assert.equal(cleared.totalTokens, 7);
  assert.equal(mergeAccountLevelLlmUsage(cleared, observed).quotaUsages, undefined, "a delayed same-version reading cannot undo expiry");
  assert.equal(mergeLlmUsagePreferringQuotas(observed, expired).quotaUsages, undefined, "Instance merge honors the withdrawal too");
  assert.equal(mergeAccountLevelLlmUsage(cleared, { ...observed, quotaObservedAt: "2026-10-03T21:02:00Z" }).quotaUsages[0].percent, 99);
  const presence = { usage: expired, instances: [{ id: "old", status: "busy", usage: observed }] };
  assert.equal(agentMemberUsage(presence).quotaUsages, undefined, "member display cannot restore an expired sibling meter via fallback");
  assert.equal(agentMemberUsage(presence).totalTokens, 7);
  const missing = { quotaState: "unknown" };
  assert.equal(mergeAccountLevelLlmUsage(missing, observed).quotaObservedAt, at);
  assert.equal(mergeAccountLevelLlmUsage(observed, missing).quotaObservedAt, at, "a delayed initial missing snapshot cannot erase the first reading");
  assert.equal(mergeLlmUsagePreferringQuotas(observed, missing).quotaUsages[0].percent, 99);
  assert.equal(agentMemberUsage({ ...presence, usage: missing }).quotaUsages[0].percent, 99);
}

// An Instance's rest is recorded when its daemon reports the exit, after its
// socket closed. The Hub pushes how the Channel's Agents then stand; the list
// merges that in place instead of reading the Channel again on a timer.
test("a rest pushed after the disconnect brings the greyed avatar back without a read", () => {
  const live = instanceRecord({ id: "ch:1", status: "busy", connectedAt: "2026-11-03T15:00:00Z", lastSeenAt: "2026-11-03T15:10:00Z" });
  const member = (instance) => ({ "ch:1": agentMember([instance], { label: "claude" }) });
  const person = { "user:owner-1": { kind: "user", label: "Owner", status: "online", instances: [] } };
  let channels = [decodeChannelSnapshot({ id: "ch", memberPresence: { ...member(live), ...person } })];
  channels = channelsAfterAgentInstanceOffline(channels, { channelId: "ch", instanceId: "ch:1" });
  assert.deepEqual(channelInstances(channels[0]), [], "the closed socket takes the live Instance away");
  const asleep = { ...live, status: "offline", rest: "sleeping", lastSeenAt: "2026-11-03T15:10:05Z" };
  const pushed = decodeChannelAgentPresence("ch", member(asleep));
  channels = channelsWithAgentPresence(channels, "ch", pushed);
  assert.equal(firstChannelInstance(channels[0]).rest, "sleeping");
  assert.deepEqual([...channels[0].presence.humans.keys()], ["user:owner-1"], "the people stay as the reader held them");
  // The disconnect can also arrive after the push: it is stale for a resting Instance.
  const late = channelsAfterAgentInstanceOffline(channels, { channelId: "ch", instanceId: "ch:1" });
  assert.equal(late, channels, "a late disconnect keeps the resting avatar");
  // A push read before a wake cannot put the woken Instance back to sleep.
  const woken = patchChannelAgentPresenceFromMessage(channels[0], {
    channelId: "ch",
    sentAt: "2026-11-03T15:20:00Z",
    from: { kind: "agent", identityId: "ch:1", instanceId: "ch:1", channelInstanceId: "1" },
  });
  const stale = channelsWithAgentPresence([woken], "ch", pushed);
  assert.equal(firstChannelInstance(stale[0]).status, "busy");
  // A Channel the reader has not loaded, and an empty or malformed push, change nothing.
  assert.equal(channelsWithAgentPresence(channels, "other", pushed), channels);
  assert.equal(decodeChannelAgentPresence("ch", undefined), undefined);
  assert.equal(decodeChannelAgentPresence("ch", []), undefined);
});

// Counts and the unread list count an Agent's declared waits, which end when
// it stops or its wake fails, never when it sleeps or wakes.
test("only a stop or a failed wake in a pushed presence ends the waits the counts hold", () => {
  const instance = (rest) => instanceRecord({
    id: "ch:1",
    status: rest ? "offline" : "busy",
    ...(rest ? { rest } : {}),
    connectedAt: "2026-11-03T15:00:00Z",
    lastSeenAt: "2026-11-03T15:10:00Z",
  });
  const agents = (...instances) => decodeChannelAgentPresence(
    "ch",
    instances.length ? { "ch:1": agentMember(instances, { label: "claude" }) } : {},
  );
  for (const [before, after, expected, message] of [
    [agents(instance()), agents(instance("sleeping")), false, "a sleep keeps its waits"],
    [agents(instance("sleeping")), agents(instance()), false, "a wake keeps them"],
    [agents(instance("sleeping")), agents(), true, "a stopped asker leaves and waits no more"],
    [agents(instance("sleeping")), agents(instance("wake_failed")), true],
    [undefined, agents(instance("wake_failed")), true],
    [undefined, agents(instance("sleeping")), false],
  ]) {
    assert.equal(agentPresenceEndsWaits(before, after), expected, message);
  }
});
